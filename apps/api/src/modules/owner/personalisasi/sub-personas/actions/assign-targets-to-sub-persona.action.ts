import type { Tx } from "../../../../../db/client";
import type { ParentPersona } from "../sub-persona.types";

export interface AssignSubPersonaTargetsInput {
  access_rule_ids: string[];
  mode?: "assign" | "unassign" | "replace";
}

function normalizePhoneDigits(val: string): string {
  const digits = val.replace(/[^0-9]/g, "");
  return digits.startsWith("0") ? "62" + digits.slice(1) : digits;
}

/**
 * Menugaskan atau melepas kontak/grup (channel_access_rules) pada satu cabang Sub-Persona.
 * Menyelaraskan persona_mode dengan parent_persona serta melindungi kontak utama owner.
 */
export async function assignTargetsToSubPersonaAction(
  tx: Tx,
  ownerId: string,
  subPersonaId: string,
  input: AssignSubPersonaTargetsInput
): Promise<{ sub_persona_id: string; updated_count: number } | null> {
  const [sub] = await tx<{ id: string; parent_persona: ParentPersona }[]>`
    SELECT id, parent_persona
    FROM sub_personas
    WHERE owner_id = ${ownerId}::uuid AND id = ${subPersonaId}::uuid
    LIMIT 1;
  `;
  if (!sub) return null;

  const mode = input.mode || "assign";
  const uniqueIds = Array.from(new Set(input.access_rule_ids.map((id) => id.trim()).filter(Boolean)));

  if (mode === "unassign") {
    if (uniqueIds.length === 0) return { sub_persona_id: subPersonaId, updated_count: 0 };
    const updated = await tx<{ id: string }[]>`
      UPDATE channel_access_rules
      SET sub_persona_id = NULL, updated_at = now()
      WHERE owner_id = ${ownerId}::uuid
        AND sub_persona_id = ${subPersonaId}::uuid
        AND id = ANY(${uniqueIds}::uuid[])
      RETURNING id;
    `;
    return { sub_persona_id: subPersonaId, updated_count: updated.length };
  }

  // Validasi proteksi kontak utama owner jika cabang berada di bawah Induk Admin Toko
  if (uniqueIds.length > 0 && sub.parent_persona === "admin") {
    const [ownerRow] = await tx<{ phone: string | null }[]>`
      SELECT phone FROM owners WHERE id = ${ownerId}::uuid LIMIT 1;
    `;
    const [botCfg] = await tx<{ allowed_contacts?: any }[]>`
      SELECT allowed_contacts FROM bot_configs WHERE owner_id = ${ownerId}::uuid LIMIT 1;
    `;
    const normOwner = normalizePhoneDigits(ownerRow?.phone || "");
    const allowedContacts: string[] = Array.isArray(botCfg?.allowed_contacts)
      ? botCfg.allowed_contacts.map(String)
      : [];

    const targets = await tx<{
      id: string;
      channel: string;
      target_type: string;
      target_id: string;
    }[]>`
      SELECT id, channel, target_type, target_id
      FROM channel_access_rules
      WHERE owner_id = ${ownerId}::uuid
        AND id = ANY(${uniqueIds}::uuid[]);
    `;

    for (const t of targets) {
      if (t.target_type !== "number") continue;
      const normTarget = normalizePhoneDigits(t.target_id);
      const isOwnerPhone = Boolean(t.channel === "whatsapp" && normOwner && normTarget === normOwner);
      const isAllowed = allowedContacts.some(
        (c) => c === t.target_id || (normTarget && normalizePhoneDigits(c) === normTarget)
      );
      if (isOwnerPhone || isAllowed) {
        throw new Error(
          "Kontak utama pemilik usaha terkunci pada Induk Owner dan tidak dapat dipindahkan ke cabang Admin Toko."
        );
      }
    }
  }

  if (mode === "replace") {
    await tx`
      UPDATE channel_access_rules
      SET sub_persona_id = NULL, updated_at = now()
      WHERE owner_id = ${ownerId}::uuid
        AND sub_persona_id = ${subPersonaId}::uuid
        AND (${uniqueIds.length > 0 ? tx`NOT (id = ANY(${uniqueIds}::uuid[]))` : tx`true`});
    `;
  }

  if (uniqueIds.length === 0) {
    return { sub_persona_id: subPersonaId, updated_count: 0 };
  }

  const assigned = await tx<{ id: string }[]>`
    UPDATE channel_access_rules
    SET sub_persona_id = ${subPersonaId}::uuid,
        persona_mode = ${sub.parent_persona},
        updated_at = now()
    WHERE owner_id = ${ownerId}::uuid
      AND id = ANY(${uniqueIds}::uuid[])
    RETURNING id;
  `;

  return { sub_persona_id: subPersonaId, updated_count: assigned.length };
}
