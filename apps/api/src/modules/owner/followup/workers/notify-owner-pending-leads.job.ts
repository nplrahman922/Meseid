import { withSystemContext, type Tx } from "../../../../db/client";
import { env } from "../../../../config/env";
import { createModuleLogger } from "../../../../logs";
import {
  normalizeProactiveFollowupConfig,
  type ProactiveFollowupConfig,
} from "../followup.types";
import { recordFollowupEventAction } from "../actions/record-followup-event.action";

const notifyLogger = createModuleLogger("notify-owner-pending-leads");

export interface PendingLeadNotifyRow {
  id: string;
  owner_id: string;
  short_code: string;
  channel: "whatsapp" | "telegram";
  customer_name: string | null;
  customer_phone_masked: string | null;
  last_customer_message_at: Date | string;
  potential_score: number;
  potential_level: string;
  ai_summary: string;
  draft_message: string;
  owner_phone: string | null;
  proactive_followup_config: unknown;
}

export function buildOwnerFollowupApprovalText(row: PendingLeadNotifyRow): string {
  const custLabel = row.customer_name
    ? `${row.customer_name} (${row.customer_phone_masked || row.channel})`
    : row.customer_phone_masked || "Pelanggan";
  const hoursAgo = Math.max(
    1,
    Math.round((Date.now() - new Date(row.last_customer_message_at).getTime()) / 3_600_000)
  );
  const levelLabel =
    row.potential_level === "high"
      ? "Tinggi"
      : row.potential_level === "medium"
        ? "Sedang"
        : "Rendah";

  return [
    `*Prospek Potensial Terdeteksi (#${row.short_code})*`,
    "",
    `Pelanggan: ${custLabel} · ${row.channel === "telegram" ? "Telegram" : "WhatsApp"}`,
    `Diam sejak: ${hoursAgo} jam lalu · Potensi: ${levelLabel} (${row.potential_score}%)`,
    "",
    `*Ringkasan AI:*`,
    row.ai_summary,
    "",
    `*Draf Pesan Follow-Up:*`,
    `"${row.draft_message}"`,
    "",
    `Balas pesan ini dengan pilihan jadwal:`,
    `• *3h* → Setujui & jadwalkan 3 hari lagi`,
    `• *1m* → Setujui & jadwalkan 1 minggu lagi`,
    `• *1b* → Setujui & jadwalkan 1 bulan lagi`,
    `• *kirim* → Kirim sekarang (di jam operasional)`,
    `• *batal* → Abaikan prospek ini`,
    `_(Atau edit draf lengkap di Dashboard -> Prospek & Follow-Up)_`,
  ].join("\n");
}

async function resolveOwnerNotifyTarget(
  tx: Tx,
  ownerId: string,
  ownerPhone: string | null,
  cfg: ProactiveFollowupConfig
): Promise<{ channel: "whatsapp" | "telegram"; recipient: string; sessionRef: string | null; botId: string | null } | null> {
  if (cfg.notify_channel === "dashboard_only") return null;

  const conns = await tx<{ channel: string; external_account_id: string | null; session_ref: string | null }[]>`
    SELECT channel, external_account_id, session_ref
    FROM channel_connections
    WHERE owner_id = ${ownerId}::uuid
      AND status = 'connected'
    ORDER BY updated_at DESC;
  `;
  if (conns.length === 0) return null;

  const waConn = conns.find((c) => c.channel === "whatsapp");
  const tgConn = conns.find((c) => c.channel === "telegram");

  const preferTg = cfg.notify_channel === "telegram" || (cfg.notify_channel === "auto" && !waConn && Boolean(tgConn));
  if (preferTg && tgConn) {
    let recipient = cfg.custom_notify_recipient;
    if (!recipient) {
      const [tgRule] = await tx<{ target_id: string }[]>`
        SELECT target_id FROM channel_access_rules
        WHERE owner_id = ${ownerId}::uuid AND channel = 'telegram' AND persona_mode = 'assistant' AND status = 'active'
        ORDER BY updated_at DESC LIMIT 1;
      `;
      recipient = tgRule?.target_id || null;
    }
    if (!recipient) return null;
    return { channel: "telegram", recipient, sessionRef: null, botId: tgConn.external_account_id };
  }

  if (waConn) {
    const recipient = cfg.custom_notify_recipient || ownerPhone?.trim() || null;
    if (!recipient) return null;
    return {
      channel: "whatsapp",
      recipient,
      sessionRef: waConn.session_ref?.trim() || `owner_${ownerId.replace(/-/g, "_")}`,
      botId: waConn.external_account_id,
    };
  }

  return null;
}

export async function runNotifyOwnerPendingLeadsJob(
  fetchFn: typeof fetch = fetch
): Promise<{ notified: number; skipped: number }> {
  return await withSystemContext(async (tx) => {
    const pendingRows = await tx<PendingLeadNotifyRow[]>`
      SELECT
        pfl.id, pfl.owner_id, pfl.short_code, pfl.channel,
        pfl.customer_name, pfl.customer_phone_masked, pfl.last_customer_message_at,
        pfl.potential_score, pfl.potential_level, pfl.ai_summary, pfl.draft_message,
        o.phone AS owner_phone, bc.proactive_followup_config
      FROM proactive_followup_leads pfl
      JOIN owners o ON o.id = pfl.owner_id
      LEFT JOIN bot_configs bc ON bc.owner_id = pfl.owner_id
      WHERE pfl.status = 'pending_approval'
        AND pfl.owner_notified_at IS NULL
      ORDER BY pfl.created_at ASC
      LIMIT 15
      FOR UPDATE OF pfl SKIP LOCKED;
    `;

    let notified = 0;
    let skipped = 0;

    for (const row of pendingRows) {
      try {
        const cfg = normalizeProactiveFollowupConfig(row.proactive_followup_config);
        const target = await resolveOwnerNotifyTarget(tx, row.owner_id, row.owner_phone, cfg);

        if (!target) {
          await tx`
            UPDATE proactive_followup_leads
            SET owner_notified_at = now(), owner_notify_channel = 'dashboard', updated_at = now()
            WHERE id = ${row.id}::uuid;
          `;
          skipped++;
          continue;
        }

        const message = buildOwnerFollowupApprovalText(row);
        const bodyPayload =
          target.channel === "telegram"
            ? {
                channel: "telegram",
                bot_id: target.botId,
                recipient_id: target.recipient,
                message,
                options: {
                  action_buttons: [
                    { label: "3 Hari", callback_data: `fu:${row.short_code}:3_days` },
                    { label: "1 Minggu", callback_data: `fu:${row.short_code}:1_week` },
                    { label: "1 Bulan", callback_data: `fu:${row.short_code}:1_month` },
                    { label: "Kirim", callback_data: `fu:${row.short_code}:now` },
                    { label: "Batal", callback_data: `fu:${row.short_code}:dismiss` },
                  ],
                },
              }
            : {
                channel: "whatsapp",
                session_id: target.sessionRef,
                recipient_id: target.recipient,
                message,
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
          throw new Error(`Bot Gateway HTTP ${res.status}`);
        }

        await tx`
          UPDATE proactive_followup_leads
          SET owner_notified_at = now(), owner_notify_channel = ${target.channel}, updated_at = now()
          WHERE id = ${row.id}::uuid;
        `;

        await recordFollowupEventAction(tx, {
          ownerId: row.owner_id,
          leadId: row.id,
          eventType: "owner_notified",
          actorSource: "system",
          detail: { channel: target.channel },
        });
        notified++;
      } catch (err: any) {
        notifyLogger.warn(`Gagal kirim notifikasi prospek ${row.short_code}: ${err.message}`);
        await tx`
          UPDATE proactive_followup_leads
          SET owner_notified_at = now(), owner_notify_channel = 'dashboard', updated_at = now()
          WHERE id = ${row.id}::uuid;
        `;
        skipped++;
      }
    }

    return { notified, skipped };
  });
}
