import { withSystemContext, Tx } from "../../../../db/client";
import { env } from "../../../../config/env";
import { createModuleLogger } from "../../../../logs";
import { formatIndoDateRange } from "../../../chat/pipeline/schedule-format.util";
import { resolveOwnerSalutation } from "../../../chat/pipeline/owner-salutation.resolver";
import { formatLeadDurationLabel } from "../../../chat/pipeline/schedule-reply-template.util";

const workerLogger = createModuleLogger("dispatch-due-reminders");

export interface ClaimedDueReminderRow {
  reminder_id: string;
  owner_id: string;
  schedule_id: string;
  channel: "whatsapp" | "telegram";
  recipient: string;
  lead_minutes: number;
  title: string;
  start_at: Date | string;
  end_at: Date | string;
  owner_name: string | null;
  owner_timezone: string | null;
  assistant_persona_prompt: string | null;
  origin_chat_type?: string | null;
  created_by_name?: string | null;
}

function isGroupReminderRow(row: ClaimedDueReminderRow): boolean {
  if (row.origin_chat_type === "group") return true;
  const r = row.recipient?.trim() || "";
  return r.endsWith("@g.us") || /^-100\d+$/.test(r) || /^-\d{6,}$/.test(r);
}

export function buildReminderDispatchText(row: ClaimedDueReminderRow): string {
  const isGroup = isGroupReminderRow(row);
  const salutation = isGroup
    ? "Tim"
    : resolveOwnerSalutation({
        assistantPersonaPrompt: row.assistant_persona_prompt,
        ownerName: row.owner_name,
      });
  const tz = row.owner_timezone || "Asia/Jakarta";
  const rangeStr = formatIndoDateRange(
    new Date(row.start_at).toISOString(),
    new Date(row.end_at).toISOString(),
    tz
  );
  const creatorLine =
    isGroup && row.created_by_name?.trim()
      ? `\n• Dijadwalkan oleh: ${row.created_by_name.trim()}`
      : "";

  if (row.lead_minutes <= 0) {
    return (
      `🚀 *Jadwal Dimulai Sekarang*\n\n` +
      `Halo ${salutation}, agenda berikut sudah tepat waktunya dimulai:\n` +
      `• Acara: ${row.title}\n` +
      `• Waktu: ${rangeStr}${creatorLine}`
    );
  }

  const label = formatLeadDurationLabel(row.lead_minutes).replace(/\s+sebelumnya$/i, " lagi");
  return (
    `⏰ *Pengingat Jadwal (${label})*\n\n` +
    `Halo ${salutation}, ${isGroup ? "agenda tim" : "agenda Anda"} sebentar lagi dimulai:\n` +
    `• Acara: ${row.title}\n` +
    `• Waktu: ${rangeStr}${creatorLine}`
  );
}

/**
 * Memproses antrean pengingat yang sudah jatuh tempo secara atomik & fail-closed.
 */
export async function dispatchDueRemindersTx(
  tx: Tx,
  options?: { fetchFn?: typeof fetch; limit?: number }
): Promise<{ claimed: number; sent: number; failed: number }> {
  const fetchFn = options?.fetchFn ?? fetch;
  const batchLimit = options?.limit ?? 20;

  const claimed = await tx<ClaimedDueReminderRow[]>`
    WITH due AS (
      SELECT r.id
      FROM reminders r
      JOIN schedules s ON s.id = r.schedule_id
      WHERE r.status = 'pending'
        AND r.remind_at <= now()
        AND s.status = 'confirmed'
      ORDER BY r.remind_at ASC
      LIMIT ${batchLimit}
      FOR UPDATE OF r SKIP LOCKED
    ),
    marked AS (
      UPDATE reminders r
      SET status = 'sending', updated_at = now()
      FROM due
      WHERE r.id = due.id
      RETURNING r.id, r.owner_id, r.schedule_id, r.channel, r.recipient, r.lead_minutes
    )
    SELECT
      m.id AS reminder_id,
      m.owner_id,
      m.schedule_id,
      m.channel,
      m.recipient,
      m.lead_minutes,
      s.title,
      s.start_at,
      s.end_at,
      s.origin_chat_type,
      s.created_by_name,
      o.owner_name,
      o.timezone AS owner_timezone,
      bc.assistant_persona_prompt
    FROM marked m
    JOIN schedules s ON s.id = m.schedule_id
    JOIN owners o ON o.id = m.owner_id
    LEFT JOIN bot_configs bc ON bc.owner_id = m.owner_id;
  `;

  let sent = 0;
  let failed = 0;

  for (const row of claimed) {
    try {
      const [conn] = await tx<{
        external_account_id: string | null;
        session_ref: string | null;
        status: string;
      }[]>`
        SELECT external_account_id, session_ref, status
        FROM channel_connections
        WHERE owner_id = ${row.owner_id}::uuid
          AND channel = ${row.channel}
          AND status = 'connected'
        ORDER BY updated_at DESC
        LIMIT 1;
      `;

      if (!conn || !row.recipient?.trim()) {
        throw new Error(`Kanal ${row.channel} belum terhubung atau kontak tujuan kosong (fail-closed).`);
      }

      const message = buildReminderDispatchText(row);
      const bodyPayload =
        row.channel === "telegram"
          ? {
              channel: "telegram",
              bot_id: conn.external_account_id,
              recipient_id: row.recipient,
              message,
            }
          : {
              channel: "whatsapp",
              session_id: conn.session_ref?.trim() || `owner_${row.owner_id.replace(/-/g, "_")}`,
              recipient_id: row.recipient,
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
        const errText = await res.text();
        throw new Error(`Bot Gateway HTTP ${res.status}: ${errText}`);
      }

      await tx`
        UPDATE reminders
        SET status = 'sent', sent_at = now(), error_message = NULL, updated_at = now()
        WHERE id = ${row.reminder_id}::uuid;
      `;
      sent++;
    } catch (err: any) {
      const errMsg = String(err?.message || "Gagal mengirim pengingat").slice(0, 500);
      await tx`
        UPDATE reminders
        SET status = 'failed', error_message = ${errMsg}, updated_at = now()
        WHERE id = ${row.reminder_id}::uuid;
      `;
      failed++;
      workerLogger.warn(`Pengingat gagal dikirim (id=${row.reminder_id}): ${errMsg}`);
    }
  }

  return { claimed: claimed.length, sent, failed };
}

export async function runDispatchDueRemindersJob() {
  return await withSystemContext(async (tx) => {
    return await dispatchDueRemindersTx(tx);
  });
}
