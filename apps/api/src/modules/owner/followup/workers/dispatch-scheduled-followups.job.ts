import { withSystemContext, type Tx } from "../../../../db/client";
import { env } from "../../../../config/env";
import { createModuleLogger } from "../../../../logs";
import { publishOwnerRealtimeEvent } from "../../../realtime";
import { getOwnerSubscriptionTierAction } from "../../personalisasi/presets/actions/get-owner-subscription-tier.action";
import {
  computeAntiSpamJitterMs,
  computeFollowupScheduledAt,
  isTimestampWithinBusinessHours,
} from "../followup-schedule.helper";
import { normalizeProactiveFollowupConfig } from "../followup.types";
import { recordFollowupEventAction } from "../actions/record-followup-event.action";

const dispatchLogger = createModuleLogger("dispatch-scheduled-followups");

export interface ClaimedDueFollowupRow {
  id: string;
  owner_id: string;
  short_code: string;
  channel: "whatsapp" | "telegram";
  customer_sender_id: string;
  draft_message: string;
  final_message: string | null;
  timezone: string | null;
  business_hours: unknown;
  proactive_followup_config: unknown;
}

export async function dispatchScheduledFollowupsTx(
  tx: Tx,
  options?: {
    fetchFn?: typeof fetch;
    sleepFn?: (ms: number) => Promise<void>;
    limit?: number;
  }
): Promise<{ claimed: number; sent: number; deferred: number; failed: number }> {
  const fetchFn = options?.fetchFn ?? fetch;
  const sleepFn = options?.sleepFn ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const limit = Math.min(10, Math.max(1, options?.limit ?? 5));

  const claimed = await tx<ClaimedDueFollowupRow[]>`
    WITH due AS (
      SELECT id
      FROM proactive_followup_leads
      WHERE status = 'scheduled'
        AND scheduled_send_at <= now()
      ORDER BY scheduled_send_at ASC
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    ),
    marked AS (
      UPDATE proactive_followup_leads pfl
      SET status = 'sending', updated_at = now()
      FROM due
      WHERE pfl.id = due.id
      RETURNING pfl.id, pfl.owner_id, pfl.short_code, pfl.channel,
                pfl.customer_sender_id, pfl.draft_message, pfl.final_message
    )
    SELECT
      m.*,
      o.timezone,
      bc.business_hours,
      bc.proactive_followup_config
    FROM marked m
    JOIN owners o ON o.id = m.owner_id
    LEFT JOIN bot_configs bc ON bc.owner_id = m.owner_id;
  `;

  let sent = 0;
  let deferred = 0;
  let failed = 0;
  const sentPerOwner = new Map<string, number>();

  for (const row of claimed) {
    try {
      // 1. Fail-closed: pastikan bukan grup
      if (row.customer_sender_id.endsWith("@g.us") || row.customer_sender_id.startsWith("-")) {
        throw new Error("Follow-up proaktif hanya diizinkan untuk chat pribadi pelanggan.");
      }

      // 2. Pastikan masih akun Pro aktif
      const tier = await getOwnerSubscriptionTierAction(tx, row.owner_id);
      if (!tier.is_pro) {
        throw new Error("Akun bukan Paket Pro aktif (fail-closed).");
      }

      // 3. Cek apakah nomor diblokir/dinonaktifkan sebelum kirim
      const [blockedRule] = await tx<{ status: string }[]>`
        SELECT status
        FROM channel_access_rules
        WHERE owner_id = ${row.owner_id}::uuid
          AND channel = ${row.channel}
          AND target_id = ${row.customer_sender_id}
          AND status IN ('blocked', 'disabled')
        LIMIT 1;
      `;
      if (blockedRule) {
        await tx`
          UPDATE proactive_followup_leads
          SET status = 'dismissed', error_message = 'Kontak diblokir/nonaktif', updated_at = now()
          WHERE id = ${row.id}::uuid;
        `;
        await recordFollowupEventAction(tx, {
          ownerId: row.owner_id,
          leadId: row.id,
          eventType: "dismissed",
          actorSource: "anti_spam_guard",
          detail: { reason: "contact_blocked_or_disabled" },
        });
        deferred++;
        continue;
      }

      // 4. Cek Jam Operasional (jika respect_operating_hours aktif, geser ke jam buka terdekat)
      const cfg = normalizeProactiveFollowupConfig(row.proactive_followup_config);
      const tz = row.timezone || "Asia/Jakarta";
      if (
        cfg.respect_operating_hours &&
        !isTimestampWithinBusinessHours(new Date(), tz, row.business_hours)
      ) {
        const nextOpen = computeFollowupScheduledAt({
          interval: "now",
          timeZone: tz,
          businessHours: row.business_hours,
          respectOperatingHours: true,
        });
        await tx`
          UPDATE proactive_followup_leads
          SET status = 'scheduled', scheduled_send_at = ${nextOpen.toISOString()}::timestamptz, updated_at = now()
          WHERE id = ${row.id}::uuid;
        `;
        deferred++;
        continue;
      }

      // 5. Cek kuota harian anti-spam per owner
      const [todayAgg] = await tx<{ cnt: number }[]>`
        SELECT COUNT(*)::int AS cnt
        FROM proactive_followup_leads
        WHERE owner_id = ${row.owner_id}::uuid
          AND status IN ('sent', 'converted')
          AND sent_at >= date_trunc('day', now());
      `;
      const sentSoFar = Number(todayAgg?.cnt ?? 0);
      if (sentSoFar >= cfg.daily_send_limit) {
        const tomorrow = new Date(Date.now() + 12 * 60 * 60 * 1000);
        await tx`
          UPDATE proactive_followup_leads
          SET status = 'scheduled', scheduled_send_at = ${tomorrow.toISOString()}::timestamptz, updated_at = now()
          WHERE id = ${row.id}::uuid;
        `;
        deferred++;
        continue;
      }

      // 6. Anti-spam WhatsApp jitter (15-45 detik) jika sudah mengirim pesan lain di sesi owner ini
      const ownerBatchSent = sentPerOwner.get(row.owner_id) ?? 0;
      if (ownerBatchSent > 0 && row.channel === "whatsapp") {
        await sleepFn(computeAntiSpamJitterMs(15, 45));
      }

      // 7. Pastikan kanal terhubung & selalu pakai session owner_<owner_id> (DILARANG 'default')
      const [conn] = await tx<{ external_account_id: string | null; session_ref: string | null }[]>`
        SELECT external_account_id, session_ref
        FROM channel_connections
        WHERE owner_id = ${row.owner_id}::uuid
          AND channel = ${row.channel}
          AND status = 'connected'
        ORDER BY updated_at DESC
        LIMIT 1;
      `;
      if (!conn) {
        throw new Error(`Kanal ${row.channel} belum terhubung (fail-closed).`);
      }

      const messageText = (row.final_message || row.draft_message || "").trim();
      if (!messageText) {
        throw new Error("Isi pesan follow-up kosong.");
      }

      const bodyPayload =
        row.channel === "telegram"
          ? {
              channel: "telegram",
              bot_id: conn.external_account_id,
              recipient_id: row.customer_sender_id,
              message: messageText,
            }
          : {
              channel: "whatsapp",
              session_id: conn.session_ref?.trim() || `owner_${row.owner_id.replace(/-/g, "_")}`,
              recipient_id: row.customer_sender_id,
              message: messageText,
            };

      const res = await fetchFn(`${env.BOT_INTERNAL_URL}/send`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-internal-secret": env.INTERNAL_API_SECRET,
        },
        body: JSON.stringify(bodyPayload),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Bot Gateway HTTP ${res.status}: ${errText}`);
      }

      // 8. Simpan ke conversation_messages agar memori AI CS langsung nyambung saat pelanggan membalas!
      await tx`
        INSERT INTO conversation_messages (
          owner_id, channel, sender_id, is_owner, persona, role, content
        )
        VALUES (
          ${row.owner_id}::uuid, ${row.channel}, ${row.customer_sender_id},
          false, 'admin', 'assistant', ${messageText}
        );
      `;

      await tx`
        UPDATE proactive_followup_leads
        SET status = 'sent', sent_at = now(), error_message = NULL, updated_at = now()
        WHERE id = ${row.id}::uuid;
      `;

      await recordFollowupEventAction(tx, {
        ownerId: row.owner_id,
        leadId: row.id,
        eventType: "sent",
        actorSource: "dispatcher_worker",
        detail: { channel: row.channel },
      });

      publishOwnerRealtimeEvent(row.owner_id, ["followup", "beranda"], "followup_sent", {
        immediate: true,
      });

      sentPerOwner.set(row.owner_id, ownerBatchSent + 1);
      sent++;
    } catch (err: any) {
      const errMsg = String(err?.message || "Gagal mengirim follow-up").slice(0, 500);
      await tx`
        UPDATE proactive_followup_leads
        SET status = 'failed', error_message = ${errMsg}, updated_at = now()
        WHERE id = ${row.id}::uuid;
      `;
      await recordFollowupEventAction(tx, {
        ownerId: row.owner_id,
        leadId: row.id,
        eventType: "failed",
        actorSource: "dispatcher_worker",
        detail: { error: errMsg },
      });
      dispatchLogger.warn(`Follow-up ${row.short_code} gagal dikirim: ${errMsg}`);
      failed++;
    }
  }

  return { claimed: claimed.length, sent, deferred, failed };
}

export async function runDispatchScheduledFollowupsJob() {
  return await withSystemContext(async (tx) => {
    return await dispatchScheduledFollowupsTx(tx);
  });
}
