import type { Tx } from "../../../../../db/client";
import type { ParentPersona } from "../sub-persona.types";

export interface SyncSubPersonaKbInput {
  kb_ids?: string[];
  sheet_source_ids?: string[];
}

export interface SyncSubPersonaKbResult {
  sub_persona_id: string;
  kb_ids: string[];
  sheet_source_ids: string[];
}

/**
 * Menyelaraskan daftar entri KB & Live Sheet yang terhubung ke satu Sub-Persona.
 * Fail-closed: sub-persona di bawah Admin Toko DILARANG menautkan KB/Sheet is_internal = true.
 */
export async function syncSubPersonaKbAction(
  tx: Tx,
  ownerId: string,
  subPersonaId: string,
  input: SyncSubPersonaKbInput
): Promise<SyncSubPersonaKbResult | null> {
  const [sub] = await tx<{ id: string; parent_persona: ParentPersona }[]>`
    SELECT id, parent_persona
    FROM sub_personas
    WHERE owner_id = ${ownerId}::uuid AND id = ${subPersonaId}::uuid
    LIMIT 1;
  `;
  if (!sub) return null;

  if (input.kb_ids !== undefined) {
    const uniqueKbIds = Array.from(new Set(input.kb_ids.map((v) => v.trim()).filter(Boolean)));
    if (uniqueKbIds.length > 0) {
      const kbRows = await tx<{ id: string; is_internal: boolean }[]>`
        SELECT id, is_internal
        FROM knowledge_base
        WHERE owner_id = ${ownerId}::uuid
          AND id = ANY(${uniqueKbIds}::uuid[]);
      `;
      if (kbRows.length !== uniqueKbIds.length) {
        throw new Error("Sebagian entri Knowledge Base yang dipilih tidak ditemukan.");
      }
      if (sub.parent_persona === "admin" && kbRows.some((k) => k.is_internal)) {
        throw new Error(
          "Sub-persona di bawah Induk Admin Toko dilarang menautkan Knowledge Base Internal."
        );
      }
    }

    await tx`
      DELETE FROM sub_persona_kb_links
      WHERE owner_id = ${ownerId}::uuid AND sub_persona_id = ${subPersonaId}::uuid;
    `;
    for (const kbId of uniqueKbIds) {
      await tx`
        INSERT INTO sub_persona_kb_links (owner_id, sub_persona_id, kb_id)
        VALUES (${ownerId}::uuid, ${subPersonaId}::uuid, ${kbId}::uuid)
        ON CONFLICT (sub_persona_id, kb_id) DO NOTHING;
      `;
    }
  }

  if (input.sheet_source_ids !== undefined) {
    const uniqueSheetIds = Array.from(
      new Set(input.sheet_source_ids.map((v) => v.trim()).filter(Boolean))
    );
    if (uniqueSheetIds.length > 0) {
      const sheetRows = await tx<{ id: string; is_internal: boolean }[]>`
        SELECT id, is_internal
        FROM kb_sheet_sources
        WHERE owner_id = ${ownerId}::uuid
          AND id = ANY(${uniqueSheetIds}::uuid[]);
      `;
      if (sheetRows.length !== uniqueSheetIds.length) {
        throw new Error("Sebagian sumber Live Spreadsheet yang dipilih tidak ditemukan.");
      }
      if (sub.parent_persona === "admin" && sheetRows.some((s) => s.is_internal)) {
        throw new Error(
          "Sub-persona di bawah Induk Admin Toko dilarang menautkan Live Spreadsheet Internal."
        );
      }
    }

    await tx`
      DELETE FROM sub_persona_sheet_links
      WHERE owner_id = ${ownerId}::uuid AND sub_persona_id = ${subPersonaId}::uuid;
    `;
    for (const sheetId of uniqueSheetIds) {
      await tx`
        INSERT INTO sub_persona_sheet_links (owner_id, sub_persona_id, sheet_source_id)
        VALUES (${ownerId}::uuid, ${subPersonaId}::uuid, ${sheetId}::uuid)
        ON CONFLICT (sub_persona_id, sheet_source_id) DO NOTHING;
      `;
    }
  }

  const [finalKb, finalSheets] = await Promise.all([
    tx<{ kb_id: string }[]>`
      SELECT kb_id FROM sub_persona_kb_links
      WHERE owner_id = ${ownerId}::uuid AND sub_persona_id = ${subPersonaId}::uuid;
    `,
    tx<{ sheet_source_id: string }[]>`
      SELECT sheet_source_id FROM sub_persona_sheet_links
      WHERE owner_id = ${ownerId}::uuid AND sub_persona_id = ${subPersonaId}::uuid;
    `,
  ]);

  return {
    sub_persona_id: subPersonaId,
    kb_ids: finalKb.map((r) => r.kb_id),
    sheet_source_ids: finalSheets.map((r) => r.sheet_source_id),
  };
}
