import type { Tx } from "../../../db/client";
import type { KbSheetSourceRecord } from "../../owner/kb/sheets/kb-sheet.types";
import type { KbInheritanceMode } from "../../owner/personalisasi/sub-personas/sub-persona.types";

export interface ScopedKbRow {
  id?: string;
  category: string;
  title: string;
  content: string;
  send_as_separate_bubble?: boolean | null;
}

/**
 * Memuat entri knowledge_base sesuai aturan cakupan Induk vs Sub-Persona:
 * - Induk (subPersonaId = null): hanya visibility_scope = 'root'
 * - Sub-Persona 'inherit_plus_custom': 'root' UNION tertaut di sub_persona_kb_links
 * - Sub-Persona 'custom_only': HANYA tertaut di sub_persona_kb_links
 * Tetap memfilter is_internal = false jika !isOwner (fail-closed).
 */
export async function loadScopedKnowledgeBaseRows(
  tx: Tx,
  ownerId: string,
  isOwner: boolean,
  subPersonaId?: string | null,
  kbInheritanceMode: KbInheritanceMode = "inherit_plus_custom"
): Promise<ScopedKbRow[]> {
  const reg = await tx<{ has_links: string | null }[]>`
    SELECT to_regclass('public.sub_persona_kb_links')::text AS has_links;
  `;
  const hasLinksTable = Boolean(Array.isArray(reg) && reg[0]?.has_links);

  if (!hasLinksTable) {
    return await tx<ScopedKbRow[]>`
      SELECT id, category, title, content, send_as_separate_bubble
      FROM knowledge_base
      WHERE owner_id = ${ownerId}::uuid
        AND (${isOwner ? tx`true` : tx`is_internal = false`})
      ORDER BY created_at ASC;
    `;
  }

  if (!subPersonaId) {
    return await tx<ScopedKbRow[]>`
      SELECT id, category, title, content, send_as_separate_bubble
      FROM knowledge_base
      WHERE owner_id = ${ownerId}::uuid
        AND COALESCE(visibility_scope, 'root') = 'root'
        AND (${isOwner ? tx`true` : tx`is_internal = false`})
      ORDER BY created_at ASC;
    `;
  }

  if (kbInheritanceMode === "custom_only") {
    return await tx<ScopedKbRow[]>`
      SELECT kb.id, kb.category, kb.title, kb.content, kb.send_as_separate_bubble
      FROM knowledge_base kb
      INNER JOIN sub_persona_kb_links l
        ON l.kb_id = kb.id
       AND l.owner_id = kb.owner_id
       AND l.sub_persona_id = ${subPersonaId}::uuid
      WHERE kb.owner_id = ${ownerId}::uuid
        AND (${isOwner ? tx`true` : tx`kb.is_internal = false`})
      ORDER BY kb.created_at ASC;
    `;
  }

  return await tx<ScopedKbRow[]>`
    SELECT kb.id, kb.category, kb.title, kb.content, kb.send_as_separate_bubble
    FROM knowledge_base kb
    WHERE kb.owner_id = ${ownerId}::uuid
      AND (${isOwner ? tx`true` : tx`kb.is_internal = false`})
      AND (
        COALESCE(kb.visibility_scope, 'root') = 'root'
        OR EXISTS (
          SELECT 1
          FROM sub_persona_kb_links l
          WHERE l.owner_id = kb.owner_id
            AND l.kb_id = kb.id
            AND l.sub_persona_id = ${subPersonaId}::uuid
        )
      )
    ORDER BY kb.created_at ASC;
  `;
}

/**
 * Memuat sumber Live Spreadsheet aktif (kb_sheet_sources) sesuai cakupan Induk vs Sub-Persona.
 */
export async function loadScopedKbSheetSources(
  tx: Tx,
  ownerId: string,
  isOwner: boolean,
  subPersonaId?: string | null,
  kbInheritanceMode: KbInheritanceMode = "inherit_plus_custom"
): Promise<KbSheetSourceRecord[]> {
  const reg = await tx<{ has_sheets: string | null; has_links: string | null }[]>`
    SELECT
      to_regclass('public.kb_sheet_sources')::text AS has_sheets,
      to_regclass('public.sub_persona_sheet_links')::text AS has_links;
  `;
  if (!Array.isArray(reg) || !reg[0]?.has_sheets) return [];
  const hasLinksTable = Boolean(reg[0]?.has_links);

  if (!hasLinksTable) {
    return await tx<KbSheetSourceRecord[]>`
      SELECT id, owner_id, category, title, source_mode, spreadsheet_id, spreadsheet_url,
             sheet_name, sheet_gid, header_row_index, available_columns, selected_columns,
             is_internal, is_active, ai_instructions, sync_ttl_seconds, row_count,
             snapshot_rows, snapshot_text, sync_status, last_synced_at, last_sync_error,
             created_at, updated_at
      FROM kb_sheet_sources
      WHERE owner_id = ${ownerId}::uuid
        AND is_active = true
        AND (${isOwner ? tx`true` : tx`is_internal = false`})
      ORDER BY created_at ASC;
    `;
  }

  if (!subPersonaId) {
    return await tx<KbSheetSourceRecord[]>`
      SELECT id, owner_id, category, title, source_mode, spreadsheet_id, spreadsheet_url,
             sheet_name, sheet_gid, header_row_index, available_columns, selected_columns,
             is_internal, is_active, ai_instructions, sync_ttl_seconds, row_count,
             snapshot_rows, snapshot_text, sync_status, last_synced_at, last_sync_error,
             created_at, updated_at
      FROM kb_sheet_sources
      WHERE owner_id = ${ownerId}::uuid
        AND is_active = true
        AND COALESCE(visibility_scope, 'root') = 'root'
        AND (${isOwner ? tx`true` : tx`is_internal = false`})
      ORDER BY created_at ASC;
    `;
  }

  if (kbInheritanceMode === "custom_only") {
    return await tx<KbSheetSourceRecord[]>`
      SELECT s.id, s.owner_id, s.category, s.title, s.source_mode, s.spreadsheet_id, s.spreadsheet_url,
             s.sheet_name, s.sheet_gid, s.header_row_index, s.available_columns, s.selected_columns,
             s.is_internal, s.is_active, s.ai_instructions, s.sync_ttl_seconds, s.row_count,
             s.snapshot_rows, s.snapshot_text, s.sync_status, s.last_synced_at, s.last_sync_error,
             s.created_at, s.updated_at
      FROM kb_sheet_sources s
      INNER JOIN sub_persona_sheet_links l
        ON l.sheet_source_id = s.id
       AND l.owner_id = s.owner_id
       AND l.sub_persona_id = ${subPersonaId}::uuid
      WHERE s.owner_id = ${ownerId}::uuid
        AND s.is_active = true
        AND (${isOwner ? tx`true` : tx`s.is_internal = false`})
      ORDER BY s.created_at ASC;
    `;
  }

  return await tx<KbSheetSourceRecord[]>`
    SELECT s.id, s.owner_id, s.category, s.title, s.source_mode, s.spreadsheet_id, s.spreadsheet_url,
           s.sheet_name, s.sheet_gid, s.header_row_index, s.available_columns, s.selected_columns,
           s.is_internal, s.is_active, s.ai_instructions, s.sync_ttl_seconds, s.row_count,
           s.snapshot_rows, s.snapshot_text, s.sync_status, s.last_synced_at, s.last_sync_error,
           s.created_at, s.updated_at
    FROM kb_sheet_sources s
    WHERE s.owner_id = ${ownerId}::uuid
      AND s.is_active = true
      AND (${isOwner ? tx`true` : tx`s.is_internal = false`})
      AND (
        COALESCE(s.visibility_scope, 'root') = 'root'
        OR EXISTS (
          SELECT 1
          FROM sub_persona_sheet_links l
          WHERE l.owner_id = s.owner_id
            AND l.sheet_source_id = s.id
            AND l.sub_persona_id = ${subPersonaId}::uuid
        )
      )
    ORDER BY s.created_at ASC;
  `;
}
