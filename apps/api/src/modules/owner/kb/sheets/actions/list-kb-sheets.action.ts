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
  const [rows, subTier] = await Promise.all([
    tx<KbSheetSourceRecord[]>`
      SELECT id, owner_id, category, title, source_mode, spreadsheet_id, spreadsheet_url,
             sheet_name, sheet_gid, header_row_index, available_columns, selected_columns,
             is_internal, is_active, ai_instructions, sync_ttl_seconds, row_count,
             snapshot_rows, snapshot_text, sync_status, last_synced_at, last_sync_error,
             created_at, updated_at
      FROM kb_sheet_sources
      WHERE owner_id = ${ownerId}::uuid
      ORDER BY created_at DESC;
    `,
    getOwnerSubscriptionTierAction(tx, ownerId),
  ]);

  const isPro = Boolean(subTier.is_pro);
  const limit = isPro ? PRO_MAX_LIVE_SHEETS : FREE_MAX_LIVE_SHEETS;

  return {
    items: rows.map(toKbSheetSummaryDto),
    quota: {
      used: rows.length,
      limit,
      tier: isPro ? "pro" : "free",
    },
  };
}
