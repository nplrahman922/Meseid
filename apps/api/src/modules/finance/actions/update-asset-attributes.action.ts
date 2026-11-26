import type { Tx } from "../../../db/client";
import { enqueueDriveTransactionSync } from "../sync/journal-drive-sync.worker";
import type { UpsertAssetInput } from "../keuangan.types";

/**
 * Jalur 1 — Update atribut non-jurnal Aset Tetap (`asset_name`, `useful_life_months`, `residual_value`,
 * `status`, `disposal_date`, `notes`) & hitung ulang penyusutan via `fn_fixed_assets_schedule`.
 */
export async function updateAssetAttributesAction(
  tx: Tx,
  ownerId: string,
  assetId: string,
  input: UpsertAssetInput
) {
  const [existing] = await tx<{ id: string; acquisition_cost: number; residual_value: number }[]>`
    SELECT id::text AS id, acquisition_cost::float8 AS acquisition_cost, residual_value::float8 AS residual_value
    FROM fixed_assets
    WHERE id = ${assetId}::uuid AND owner_id = ${ownerId}::uuid
    LIMIT 1;
  `;

  if (!existing) {
    throw new Error("Aset tetap tidak ditemukan.");
  }

  const nextResidual = input.residualValue !== undefined ? Number(input.residualValue) : existing.residual_value;
  if (!Number.isFinite(nextResidual) || nextResidual < 0 || nextResidual > existing.acquisition_cost) {
    throw new Error("Nilai residu tidak boleh negatif atau melebihi harga perolehan aset.");
  }
  if (input.usefulLifeMonths !== undefined && (!Number.isInteger(input.usefulLifeMonths) || input.usefulLifeMonths <= 0)) {
    throw new Error("Umur manfaat aset wajib bilangan bulat > 0 bulan.");
  }

  await tx`
    UPDATE fixed_assets
    SET asset_name = COALESCE(${input.assetName?.trim() || null}, asset_name),
        category = COALESCE(${input.category?.trim() || null}, category),
        residual_value = ${nextResidual},
        useful_life_months = COALESCE(${input.usefulLifeMonths ?? null}::integer, useful_life_months),
        depreciation_method = COALESCE(${input.depreciationMethod ?? null}, depreciation_method),
        status = COALESCE(${input.status ?? null}, status),
        disposal_date = COALESCE(${input.disposalDate ?? null}::date, disposal_date),
        notes = COALESCE(${input.notes ?? null}, notes),
        updated_at = now()
    WHERE id = ${assetId}::uuid AND owner_id = ${ownerId}::uuid;
  `;

  const [schedule] = await tx<any[]>`
    SELECT
      asset_id::text AS asset_id,
      asset_code,
      asset_name,
      category,
      account_code,
      to_char(acquisition_date, 'YYYY-MM-DD') AS acquisition_date,
      acquisition_cost::float8 AS acquisition_cost,
      residual_value::float8 AS residual_value,
      useful_life_months,
      depreciation_method,
      monthly_depreciation::float8 AS monthly_depreciation,
      elapsed_months,
      accumulated_depreciation::float8 AS accumulated_depreciation,
      book_value::float8 AS book_value,
      status
    FROM fn_fixed_assets_schedule(${ownerId}::uuid, CURRENT_DATE)
    WHERE asset_id = ${assetId}::uuid;
  `;

  enqueueDriveTransactionSync(ownerId, schedule?.acquisition_date);
  return { mode: "updated_attributes", asset: schedule };
}
