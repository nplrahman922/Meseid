import { Tx } from "../../../../db/client";
import type { ReminderPreferredChannel } from "../jadwal.types";

export interface ResolvedReminderTarget {
  channel: "whatsapp" | "telegram";
  recipient: string;
  sessionId?: string;
  botId?: string;
}

export interface ReminderTargetsResolution {
  targets: ResolvedReminderTarget[];
  channels: {
    whatsappConnected: boolean;
    ownerPhone: string | null;
    telegramConnected: boolean;
    telegramRecipient: string | null;
  };
}

function normalizeWaPhone(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/[^0-9]/g, "");
  if (digits.length < 8) return null;
  return digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
}

function extractTelegramRecipient(allowedContacts: any, ruleExternalIds: string[]): string | null {
  if (Array.isArray(allowedContacts)) {
    for (const item of allowedContacts) {
      const s = String(item).trim();
      if (/^-?\d{5,}$/.test(s)) return s;
    }
  } else if (allowedContacts && typeof allowedContacts === "object") {
    const tgList = allowedContacts.telegram || allowedContacts.owner_ids || [];
    if (Array.isArray(tgList)) {
      for (const item of tgList) {
        const s = String(item).trim();
        if (/^-?\d{5,}$/.test(s)) return s;
      }
    }
  }

  for (const id of ruleExternalIds) {
    const s = String(id).trim();
    if (/^-?\d{5,}$/.test(s)) return s;
  }
  return null;
}

/**
 * Menentukan target pengiriman pengingat milik owner secara fail-closed (AGENTS.md).
 * Sesi WhatsApp wajib memakai session_ref atau owner_<id>, tidak pernah jatuh ke "default".
 */
export async function resolveReminderTargetsAction(
  tx: Tx,
  ownerId: string,
  preferredChannel: ReminderPreferredChannel = "auto",
  customRecipient?: string | null
): Promise<ReminderTargetsResolution> {
  const [ownerRow] = await tx<{ phone: string | null }[]>`
    SELECT phone FROM owners WHERE id = ${ownerId}::uuid LIMIT 1;
  `;
  const [botCfg] = await tx<{ allowed_contacts: any }[]>`
    SELECT allowed_contacts FROM bot_configs WHERE owner_id = ${ownerId}::uuid LIMIT 1;
  `;
  const connections = await tx<{
    channel: string;
    external_account_id: string | null;
    session_ref: string | null;
    status: string;
  }[]>`
    SELECT channel, external_account_id, session_ref, status
    FROM channel_connections
    WHERE owner_id = ${ownerId}::uuid
      AND channel IN ('whatsapp', 'telegram')
      AND status = 'connected'
    ORDER BY updated_at DESC;
  `;
  const rules = await tx<{ target_id: string }[]>`
    SELECT target_id
    FROM channel_access_rules
    WHERE owner_id = ${ownerId}::uuid
      AND channel = 'telegram'
      AND target_type = 'number'
      AND persona_mode = 'assistant'
      AND status = 'active'
    ORDER BY created_at DESC
    LIMIT 5;
  `;

  const waConn = connections.find((c) => c.channel === "whatsapp");
  const tgConn = connections.find((c) => c.channel === "telegram");

  const ownerPhone = normalizeWaPhone(customRecipient || ownerRow?.phone);
  const telegramRecipient =
    (customRecipient && /^-?\d{5,}$/.test(customRecipient.trim()) ? customRecipient.trim() : null) ||
    extractTelegramRecipient(
      botCfg?.allowed_contacts,
      rules.map((r) => r.target_id)
    );

  const waTarget: ResolvedReminderTarget | null =
    waConn && ownerPhone
      ? {
          channel: "whatsapp",
          recipient: ownerPhone,
          sessionId: waConn.session_ref?.trim() || `owner_${ownerId.replace(/-/g, "_")}`,
        }
      : null;

  const tgTarget: ResolvedReminderTarget | null =
    tgConn && tgConn.external_account_id && telegramRecipient
      ? {
          channel: "telegram",
          recipient: telegramRecipient,
          botId: tgConn.external_account_id,
        }
      : null;

  const targets: ResolvedReminderTarget[] = [];
  if (preferredChannel === "whatsapp") {
    if (waTarget) targets.push(waTarget);
  } else if (preferredChannel === "telegram") {
    if (tgTarget) targets.push(tgTarget);
  } else if (preferredChannel === "both") {
    if (waTarget) targets.push(waTarget);
    if (tgTarget) targets.push(tgTarget);
  } else {
    if (waTarget) targets.push(waTarget);
    else if (tgTarget) targets.push(tgTarget);
  }

  return {
    targets,
    channels: {
      whatsappConnected: Boolean(waConn),
      ownerPhone,
      telegramConnected: Boolean(tgConn),
      telegramRecipient,
    },
  };
}
