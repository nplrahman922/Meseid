import { appSql, type Tx } from "../../../db/client";
import { resolveAndValidateJournalLines } from "../helpers/resolve-journal-lines.helper";
import { enqueueDriveTransactionSync } from "../sync/journal-drive-sync.worker";
import type { UpsertAssetInput } from "../keuangan.types";

/**
 * Mencatat Aset Tetap baru ke `fixed_assets` beserta opsional jurnal perolehan atomik
 * dan menghitung jadwal penyusutan via `fn_fixed_assets_schedule`.
 */
export async function createAssetAction(
  tx: Tx,
  ownerId: string,
  input: UpsertAssetInput
) {
  const assetName = input.assetName?.trim();
  if (!assetName) {
    throw new Error("Nama aset wajib diisi.");
  }
  const acquisitionCost = Number(input.acquisitionCost ?? 0);
  const residualValue = Number(input.residualValue ?? 0);
  const usefulLifeMonths = Number(input.usefulLifeMonths ?? 48);

  if (!Number.isFinite(acquisitionCost) || acquisitionCost <= 0) {
    throw new Error("Harga perolehan aset wajib lebih besar dari 0.");
  }
  if (!Number.isFinite(residualValue) || residualValue < 0 || residualValue > acquisitionCost) {
    throw new Error("Nilai residu aset tidak boleh negatif atau melebihi harga perolehan.");
  }
  if (!Number.isInteger(usefulLifeMonths) || usefulLifeMonths <= 0) {
    throw new Error("Umur manfaat aset (bulan) wajib bilangan bulat > 0.");
  }

  let accountId = input.accountId?.trim() || null;
  if (!accountId) {
    const code = input.accountCode?.trim() || "1201";
    const [acc] = await tx<{ id: string }[]>`
      SELECT id::text AS id FROM accounts
      WHERE owner_id = ${ownerId}::uuid
        AND (code = ${code} OR (type = 'asset' AND is_cash = false AND code NOT LIKE '129%'))
        AND active = true
      ORDER BY
        (code = ${code}) DESC,
        (code LIKE '12%' AND code NOT LIKE '129%') DESC,
        code ASC
      LIMIT 1;
    `;
    accountId = acc?.id ?? null;
  }
  if (!accountId) {
    throw new Error("Akun aset tetap tidak ditemukan.");
  }

  let assetCode = input.assetCode?.trim() || null;
  if (!assetCode) {
    const [seqRow] = await tx<{ max_seq: number }[]>`
      SELECT COALESCE(
        MAX(NULLIF(substring(asset_code FROM '([0-9]+)$'), '')::integer),
        0
      )::integer AS max_seq
      FROM fixed_assets
      WHERE owner_id = ${ownerId}::uuid;
    `;
    assetCode = `AST-${String((seqRow?.max_seq ?? 0) + 1).padStart(3, "0")}`;
  }

  const acquisitionDate = input.acquisitionDate?.trim() || new Date().toISOString().slice(0, 10);
  let purchaseJournalId = input.purchaseJournalId?.trim() || null;

  if (!purchaseJournalId && input.createPurchaseJournal) {
    const isCredit = input.paymentMode === "credit";
    const counterCode = isCredit ? "2101" : "1101";
    let counterAccId = isCredit ? input.creditAccountId?.trim() : input.cashAccountId?.trim();
    if (!counterAccId) {
      const [cAcc] = await tx<{ id: string }[]>`
        SELECT id::text AS id FROM accounts
        WHERE owner_id = ${ownerId}::uuid AND code = ${counterCode} AND active = true
        LIMIT 1;
      `;
      counterAccId = cAcc?.id;
    }
    if (!counterAccId) {
      throw new Error(`Akun lawan (${counterCode}) untuk perolehan aset tidak ditemukan.`);
    }

    const { sqlLines } = await resolveAndValidateJournalLines(tx, ownerId, [
      { accountId, debit: acquisitionCost, credit: 0, memo: `Perolehan ${assetName}` },
      {
        accountId: counterAccId,
        debit: 0,
        credit: acquisitionCost,
        memo: `Pembelian ${assetName}`,
        partyId: isCredit ? input.partyId : undefined,
        dueDate: isCredit ? input.dueDate : undefined,
      },
    ]);

    const [posted] = await tx<{ id: string }[]>`
      SELECT fn_post_journal(
        ${ownerId}::uuid,
        ${appSql.json({
          tx_date: acquisitionDate,
          description: `Perolehan Aset Tetap: ${assetName}`,
          source: "manual",
          kind: "normal",
          channel: input.channel || "dashboard",
        } as any)},
        ${appSql.json(sqlLines as any)}
      )::text AS id;
    `;
    purchaseJournalId = posted.id;
  }

  const [created] = await tx<{ id: string }[]>`
    INSERT INTO fixed_assets (
      owner_id, account_id, asset_code, asset_name, category,
      acquisition_date, acquisition_cost, residual_value, useful_life_months,
      depreciation_method, purchase_journal_id, status, notes
    )
    VALUES (
      ${ownerId}::uuid,
      ${accountId}::uuid,
      ${assetCode},
      ${assetName},
      ${input.category?.trim() || "Peralatan"},
      ${acquisitionDate}::date,
      ${acquisitionCost},
      ${residualValue},
      ${usefulLifeMonths},
      ${input.depreciationMethod || "straight_line"},
      ${purchaseJournalId}::uuid,
      ${input.status || "active"},
      ${input.notes?.trim() || null}
    )
    RETURNING id::text AS id;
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
    WHERE asset_id = ${created.id}::uuid;
  `;

  enqueueDriveTransactionSync(ownerId, acquisitionDate);
  return { mode: "created", asset: schedule, purchaseJournalId };
}
