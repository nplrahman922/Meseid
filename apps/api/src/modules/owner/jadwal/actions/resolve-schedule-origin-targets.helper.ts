import type { Tx } from "../../../../db/client";
import type { ReminderPreferredChannel } from "../jadwal.types";
import {
  resolveReminderTargetsAction,
  type ResolvedReminderTarget,
} from "./resolve-reminder-targets.action";

export interface ScheduleOriginInfo {
  origin_channel?: string | null;
  origin_chat_id?: string | null;
  origin_chat_type?: string | null;
}

/**
 * Menentukan tujuan pengiriman pengingat jadwal secara adaptif:
 * - Jika jadwal dibuat di dalam Grup (`origin_chat_type === 'group'` & `origin_chat_id` terisi):
 *   kirim pengingat langsung ke grup meeting asal (fail-closed bila kanal grup tidak connected).
 * - Jika jadwal dibuat dari DM pribadi, Dashboard, atau sinkronisasi Google Calendar:
 *   kirim ke kontak pribadi Owner via `resolveReminderTargetsAction`.
 */
export async function resolveScheduleOriginTargets(
  tx: Tx,
  ownerId: string,
  origin: ScheduleOriginInfo,
  preferredChannel: ReminderPreferredChannel,
  customRecipient?: string | null
): Promise<ResolvedReminderTarget[]> {
  if (origin.origin_chat_type === "group" && origin.origin_chat_id?.trim()) {
    const channel = origin.origin_channel;
    const recipient = origin.origin_chat_id.trim();

    if (channel !== "whatsapp" && channel !== "telegram") {
      return [];
    }

    const connections = await tx<{
      channel: string;
      external_account_id: string | null;
      session_ref: string | null;
      status: string;
    }[]>`
      SELECT channel, external_account_id, session_ref, status
      FROM channel_connections
      WHERE owner_id = ${ownerId}::uuid
        AND channel = ${channel}
        AND status = 'connected'
      ORDER BY updated_at DESC
      LIMIT 1;
    `;
    const conn = connections[0];
    if (!conn) return [];

    if (channel === "whatsapp") {
      return [
        {
          channel: "whatsapp",
          recipient,
          sessionId: conn.session_ref?.trim() || `owner_${ownerId.replace(/-/g, "_")}`,
        },
      ];
    }

    if (!conn.external_account_id) return [];
    return [
      {
        channel: "telegram",
        recipient,
        botId: conn.external_account_id,
      },
    ];
  }

  const resolved = await resolveReminderTargetsAction(
    tx,
    ownerId,
    preferredChannel,
    customRecipient
  );
  return resolved.targets;
}
