import type { Tx } from "../../../../../db/client";
import {
  mapSubPersonaRow,
  type ParentPersona,
  type SubPersonaSummaryDto,
} from "../sub-persona.types";

/**
 * Mengambil seluruh daftar Sub-Persona milik owner beserta daftar ID KB, Live Sheet, & jumlah target.
 */
export async function listSubPersonasAction(
  tx: Tx,
  ownerId: string,
  filter?: { parentPersona?: ParentPersona }
): Promise<SubPersonaSummaryDto[]> {
  const parentFilter = filter?.parentPersona;

  const rows = await tx<any[]>`
    SELECT id, owner_id, parent_persona, parent_sub_persona_id, name, description,
           bot_name_override, speaking_styles, custom_rules, compiled_persona_prompt,
           language_override, kb_inheritance_mode, override_multi_bubble,
           override_operating_hours, override_finance_mcp, override_booking,
           override_followup, override_moderation, scope_mode, is_active,
           sort_order, created_at, updated_at
    FROM sub_personas
    WHERE owner_id = ${ownerId}::uuid
      AND (${parentFilter ? tx`parent_persona = ${parentFilter}` : tx`true`})
    ORDER BY parent_persona ASC, sort_order ASC, created_at ASC;
  `;

  if (rows.length === 0) return [];

  const [kbLinks, sheetLinks, targetCounts] = await Promise.all([
    tx<{ sub_persona_id: string; kb_id: string }[]>`
      SELECT sub_persona_id, kb_id
      FROM sub_persona_kb_links
      WHERE owner_id = ${ownerId}::uuid;
    `,
    tx<{ sub_persona_id: string; sheet_source_id: string }[]>`
      SELECT sub_persona_id, sheet_source_id
      FROM sub_persona_sheet_links
      WHERE owner_id = ${ownerId}::uuid;
    `,
    tx<{ sub_persona_id: string; total: number }[]>`
      SELECT sub_persona_id, COUNT(*)::int AS total
      FROM channel_access_rules
      WHERE owner_id = ${ownerId}::uuid
        AND sub_persona_id IS NOT NULL
      GROUP BY sub_persona_id;
    `,
  ]);

  const kbMap = new Map<string, string[]>();
  for (const row of kbLinks) {
    const list = kbMap.get(row.sub_persona_id) || [];
    list.push(row.kb_id);
    kbMap.set(row.sub_persona_id, list);
  }

  const sheetMap = new Map<string, string[]>();
  for (const row of sheetLinks) {
    const list = sheetMap.get(row.sub_persona_id) || [];
    list.push(row.sheet_source_id);
    sheetMap.set(row.sub_persona_id, list);
  }

  const targetCountMap = new Map<string, number>();
  for (const row of targetCounts) {
    targetCountMap.set(row.sub_persona_id, Number(row.total ?? 0));
  }

  return rows.map((row) => {
    const mapped = mapSubPersonaRow(row);
    return {
      ...mapped,
      kb_ids: kbMap.get(mapped.id) || [],
      sheet_source_ids: sheetMap.get(mapped.id) || [],
      target_count: targetCountMap.get(mapped.id) || 0,
    };
  });
}
