import type { Tx } from "../../../../../db/client";
import { getOwnerSubscriptionTierAction } from "../../../personalisasi/presets/actions/get-owner-subscription-tier.action";
import {
  FREE_MAX_LIVE_SHEETS,
  PRO_MAX_LIVE_SHEETS,
  toKbSheetSummaryDto,
  type KbSheetQuotaInfo,
  type KbSheetSourceRecord,
  type KbSheetSummaryDto,
} from "../kb-sheet.types";

/**
 * Mengambil seluruh daftar sumber Live Spreadsheet KB milik Owner beserta info kuota paket.
 */
export async function listKbSheetsAction(
  tx: Tx,
  ownerId: string
): Promise<{ items: KbSheetSummaryDto[]; quota: KbSheetQuotaInfo }> {
  const [rows, subTier, regLinks] = await Promise.all([
    tx<KbSheetSourceRecord[]>`
      SELECT id, owner_id, category, title, source_mode, spreadsheet_id, spreadsheet_url,
             sheet_name, sheet_gid, header_row_index, available_columns, selected_columns,
             is_internal, is_active, COALESCE(visibility_scope, 'root') AS visibility_scope,
             ai_instructions, sync_ttl_seconds, row_count,
             snapshot_rows, snapshot_text, sync_status, last_synced_at, last_sync_error,
             created_at, updated_at
      FROM kb_sheet_sources
      WHERE owner_id = ${ownerId}::uuid
      ORDER BY created_at DESC;
    `,
    getOwnerSubscriptionTierAction(tx, ownerId),
    tx<{ exists: string | null }[]>`
      SELECT to_regclass('public.sub_persona_sheet_links')::text AS exists;
    `,
  ]);

  const hasLinks = Boolean(Array.isArray(regLinks) && regLinks[0]?.exists);
  const linkRows =
    hasLinks && rows.length > 0
      ? await tx<{ sheet_source_id: string; sub_persona_id: string }[]>`
          SELECT sheet_source_id, sub_persona_id
          FROM sub_persona_sheet_links
          WHERE owner_id = ${ownerId}::uuid;
        `
      : [];
  const subsBySheet = new Map<string, string[]>();
  for (const l of linkRows) {
    const list = subsBySheet.get(l.sheet_source_id) || [];
    list.push(l.sub_persona_id);
    subsBySheet.set(l.sheet_source_id, list);
  }

  const isPro = Boolean(subTier.is_pro);
  const limit = isPro ? PRO_MAX_LIVE_SHEETS : FREE_MAX_LIVE_SHEETS;

  return {
    items: rows.map((r) =>
      toKbSheetSummaryDto({
        ...r,
        sub_persona_ids: subsBySheet.get(r.id) || [],
      })
    ),
    quota: {
      used: rows.length,
      limit,
      tier: isPro ? "pro" : "free",
    },
  };
}
