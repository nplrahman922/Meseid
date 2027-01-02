import type { Tx } from "../../../../../db/client";
import type { ParentPersona } from "../sub-persona.types";

/**
 * Menyelaraskan tautan satu entri KB ke daftar sub_persona_ids (dengan proteksi anti is_internal di admin).
 */
export async function syncSingleKbSubPersonaLinks(
  tx: Tx,
  ownerId: string,
  kbId: string,
  isInternal: boolean,
  subPersonaIds: string[]
): Promise<string[]> {
  const uniqueIds = Array.from(new Set(subPersonaIds.map((s) => s.trim()).filter(Boolean)));

  if (uniqueIds.length > 0) {
    const validSubs = await tx<{ id: string; parent_persona: ParentPersona }[]>`
      SELECT id, parent_persona
      FROM sub_personas
      WHERE owner_id = ${ownerId}::uuid
        AND id = ANY(${uniqueIds}::uuid[]);
    `;
    if (validSubs.length !== uniqueIds.length) {
      throw new Error("Sebagian sub-persona yang dipilih tidak ditemukan.");
    }
    if (isInternal && validSubs.some((s) => s.parent_persona === "admin")) {
      throw new Error(
        "Entri Knowledge Base Internal (rahasia) dilarang ditautkan ke sub-persona di bawah Induk Admin Toko."
      );
    }
  }

  await tx`
    DELETE FROM sub_persona_kb_links
    WHERE owner_id = ${ownerId}::uuid AND kb_id = ${kbId}::uuid;
  `;

  for (const subId of uniqueIds) {
    await tx`
      INSERT INTO sub_persona_kb_links (owner_id, sub_persona_id, kb_id)
      VALUES (${ownerId}::uuid, ${subId}::uuid, ${kbId}::uuid)
      ON CONFLICT (sub_persona_id, kb_id) DO NOTHING;
    `;
  }

  return uniqueIds;
}

/**
 * Menyelaraskan tautan satu sumber Live Spreadsheet ke daftar sub_persona_ids (anti is_internal di admin).
 */
export async function syncSingleSheetSubPersonaLinks(
  tx: Tx,
  ownerId: string,
  sheetSourceId: string,
  isInternal: boolean,
  subPersonaIds: string[]
): Promise<string[]> {
  const uniqueIds = Array.from(new Set(subPersonaIds.map((s) => s.trim()).filter(Boolean)));

  if (uniqueIds.length > 0) {
    const validSubs = await tx<{ id: string; parent_persona: ParentPersona }[]>`
      SELECT id, parent_persona
      FROM sub_personas
      WHERE owner_id = ${ownerId}::uuid
        AND id = ANY(${uniqueIds}::uuid[]);
    `;
    if (validSubs.length !== uniqueIds.length) {
      throw new Error("Sebagian sub-persona yang dipilih tidak ditemukan.");
    }
    if (isInternal && validSubs.some((s) => s.parent_persona === "admin")) {
      throw new Error(
        "Live Spreadsheet Internal (rahasia) dilarang ditautkan ke sub-persona di bawah Induk Admin Toko."
      );
    }
  }

  await tx`
    DELETE FROM sub_persona_sheet_links
    WHERE owner_id = ${ownerId}::uuid AND sheet_source_id = ${sheetSourceId}::uuid;
  `;

  for (const subId of uniqueIds) {
    await tx`
      INSERT INTO sub_persona_sheet_links (owner_id, sub_persona_id, sheet_source_id)
      VALUES (${ownerId}::uuid, ${subId}::uuid, ${sheetSourceId}::uuid)
      ON CONFLICT (sub_persona_id, sheet_source_id) DO NOTHING;
    `;
  }

  return uniqueIds;
}
