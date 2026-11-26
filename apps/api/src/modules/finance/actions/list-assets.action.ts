import type { Tx } from "../../../db/client";
import { buildDisambiguationList } from "../helpers/finance-disambiguation.helper";

export interface ListAssetsFilter {
  asOf?: string;
  status?: "active" | "sold" | "disposed";
  q?: string;
}

/**
 * Mengambil daftar Aset Tetap beserta akumulasi penyusutan & nilai buku dari `fn_fixed_assets_schedule`.
 */
export async function listAssetsAction(
  tx: Tx,
  ownerId: string,
  filter: ListAssetsFilter = {}
) {
  const asOfDate = filter.asOf?.trim() || null;
  const pattern = filter.q?.trim() ? `%${filter.q.trim()}%` : null;

  const rows = await tx<any[]>`
    SELECT
      s.asset_id::text AS asset_id,
      s.asset_code,
      s.asset_name,
      s.category,
      s.account_code,
      to_char(s.acquisition_date, 'YYYY-MM-DD') AS acquisition_date,
      s.acquisition_cost::float8 AS acquisition_cost,
      s.residual_value::float8 AS residual_value,
      s.useful_life_months,
      s.depreciation_method,
      s.monthly_depreciation::float8 AS monthly_depreciation,
      s.elapsed_months,
      s.accumulated_depreciation::float8 AS accumulated_depreciation,
      s.book_value::float8 AS book_value,
      s.status,
      fa.purchase_journal_id::text AS purchase_journal_id,
      to_char(fa.disposal_date, 'YYYY-MM-DD') AS disposal_date,
      fa.notes
    FROM fn_fixed_assets_schedule(
      ${ownerId}::uuid,
      COALESCE(${asOfDate}::date, CURRENT_DATE)
    ) s
    JOIN fixed_assets fa ON fa.id = s.asset_id
    WHERE (${filter.status ?? null}::text IS NULL OR s.status = ${filter.status ?? null})
      AND (
        ${pattern}::text IS NULL
        OR s.asset_code ILIKE ${pattern}
        OR s.asset_name ILIKE ${pattern}
        OR s.category ILIKE ${pattern}
      )
    ORDER BY s.asset_code ASC;
  `;

  const disambiguation =
    filter.q?.trim() || rows.length > 0
      ? buildDisambiguationList(
          rows.map((r) => ({
            entityType: "asset",
            entityId: r.asset_id,
            refCode: r.asset_code,
            txDate: r.acquisition_date,
            label: `${r.asset_name} (umur ${r.useful_life_months} bln)`,
            amount: r.book_value,
            status: r.status,
          }))
        )
      : buildDisambiguationList([]);

  return { items: rows, disambiguation };
}
