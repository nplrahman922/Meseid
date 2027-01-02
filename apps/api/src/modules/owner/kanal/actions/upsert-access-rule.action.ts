import { Tx } from "../../../../db/client";
import { ChannelAccessRule, UpsertAccessRuleInput } from "../kanal-access.types";

/**
 * Menyimpan atau memperbarui aturan akses untuk satu kontak atau grup (Status, Peran, Label).
 */
export async function upsertAccessRuleAction(
  tx: Tx,
  ownerId: string,
  input: UpsertAccessRuleInput
): Promise<ChannelAccessRule> {
  const cleanTargetId = input.target_id.trim();
  const explicitTargetName = input.target_name?.trim() || "";
  const targetName = explicitTargetName || cleanTargetId;

  const hasStatus = input.status !== undefined;
  const hasPersona = input.persona_mode !== undefined;
  const hasSubPersona = input.sub_persona_id !== undefined;
  const hasTrigger = input.trigger_mode !== undefined;
  const hasCustomLabel = input.custom_label !== undefined;

  const insertStatus = input.status ?? "active";
  let insertPersona = input.persona_mode ?? "admin";
  const insertTrigger = input.trigger_mode ?? "mention_or_reply";
  const cleanCustomLabel = input.custom_label?.trim() || null;
  const requestedSubPersonaId =
    typeof input.sub_persona_id === "string" && input.sub_persona_id.trim().length > 0
      ? input.sub_persona_id.trim()
      : null;

  // Validasi Proteksi: Dilarang memblokir kontak owner utama (WhatsApp & Telegram)
  const [ownerRow] = await tx<{ phone: string | null }[]>`
    SELECT phone FROM owners WHERE id = ${ownerId}::uuid LIMIT 1;
  `;
  const [botConfig] = await tx<{ allowed_contacts?: any }[]>`
    SELECT allowed_contacts FROM bot_configs WHERE owner_id = ${ownerId}::uuid LIMIT 1;
  `;
  const cleanSender = cleanTargetId.replace(/[^0-9]/g, "");
  const cleanOwner = (ownerRow?.phone || "").replace(/[^0-9]/g, "");
  const normSender = cleanSender.startsWith("0") ? "62" + cleanSender.slice(1) : cleanSender;
  const normOwner = cleanOwner.startsWith("0") ? "62" + cleanOwner.slice(1) : cleanOwner;

  const allowedContacts: string[] = Array.isArray(botConfig?.allowed_contacts)
    ? botConfig.allowed_contacts.map(String)
    : [];

  const isOwnerPhone = Boolean(
    input.channel === "whatsapp" &&
    normOwner &&
    normSender &&
    normOwner === normSender
  );

  const isAllowedContact = allowedContacts.some((c) => {
    if (c === cleanTargetId) return true;
    const cleanC = c.replace(/[^0-9]/g, "");
    const normC = cleanC.startsWith("0") ? "62" + cleanC.slice(1) : cleanC;
    return Boolean(normC && normSender && normC === normSender);
  });

  const isOwner = Boolean(
    input.target_type === "number" && (isOwnerPhone || isAllowedContact)
  );

  if (isOwner && input.status === "blocked") {
    throw new Error("Kontak utama pemilik toko dilindungi dan tidak dapat diblokir.");
  }

  // Validasi sub_persona_id bila diisi + selaraskan persona_mode dengan induk sub-persona
  let resolvedSubPersonaId: string | null = requestedSubPersonaId;
  let resolvedSubPersonaName: string | null = null;
  let forcePersonaFromSub = false;
  if (hasSubPersona && requestedSubPersonaId) {
    const [subRow] = await tx<{ id: string; name: string; parent_persona: "assistant" | "admin" }[]>`
      SELECT id, name, parent_persona
      FROM sub_personas
      WHERE owner_id = ${ownerId}::uuid AND id = ${requestedSubPersonaId}::uuid
      LIMIT 1;
    `;
    if (!subRow) {
      throw new Error("Sub-persona yang dipilih tidak ditemukan.");
    }
    if (isOwner && subRow.parent_persona === "admin") {
      throw new Error(
        "Kontak utama pemilik usaha terkunci pada Induk Owner dan tidak dapat dipindahkan ke cabang Admin Toko."
      );
    }
    insertPersona = subRow.parent_persona;
    resolvedSubPersonaName = subRow.name;
    forcePersonaFromSub = true;
  }

  // Jika target adalah owner terverifikasi, kunci persona paten sebagai 'assistant'
  const personaMode = isOwner ? "assistant" : insertPersona;
  const clearSubOnRootSwitch = Boolean(!hasSubPersona && hasPersona && !isOwner);

  const [row] = await tx<ChannelAccessRule[]>`
    INSERT INTO channel_access_rules (
      owner_id, channel, target_type, target_id, target_name,
      custom_label, status, persona_mode, sub_persona_id, trigger_mode, updated_at
    )
    VALUES (
      ${ownerId}::uuid,
      ${input.channel},
      ${input.target_type},
      ${cleanTargetId},
      ${targetName},
      ${cleanCustomLabel},
      ${insertStatus},
      ${personaMode},
      ${resolvedSubPersonaId}::uuid,
      ${insertTrigger},
      now()
    )
    ON CONFLICT (owner_id, channel, target_id) DO UPDATE
    SET target_name = COALESCE(NULLIF(${explicitTargetName}, ''), channel_access_rules.target_name),
        custom_label = CASE WHEN ${hasCustomLabel} THEN ${cleanCustomLabel} ELSE channel_access_rules.custom_label END,
        status = CASE WHEN ${hasStatus} THEN ${insertStatus} ELSE channel_access_rules.status END,
        persona_mode = CASE
          WHEN ${isOwner} THEN 'assistant'
          WHEN ${hasPersona || forcePersonaFromSub} THEN ${personaMode}
          ELSE channel_access_rules.persona_mode
        END,
        sub_persona_id = CASE
          WHEN ${hasSubPersona} THEN ${resolvedSubPersonaId}::uuid
          WHEN ${clearSubOnRootSwitch} AND channel_access_rules.persona_mode <> ${personaMode} THEN NULL
          ELSE channel_access_rules.sub_persona_id
        END,
        trigger_mode = CASE WHEN ${hasTrigger} THEN ${insertTrigger} ELSE channel_access_rules.trigger_mode END,
        updated_at = now()
    RETURNING id, owner_id, channel, target_type, target_id, target_name,
              custom_label, status, persona_mode, sub_persona_id, trigger_mode,
              welcome_enabled, welcome_template, welcome_mention_member,
              welcome_delay_seconds, welcome_ai_enhance,
              behavior_summary, behavior_analyzed_at, last_interaction_at,
              created_at, updated_at;
  `;

  return {
    ...row,
    ...(resolvedSubPersonaName !== null ? { sub_persona_name: resolvedSubPersonaName } : {}),
    is_owner: isOwner,
  };
}
