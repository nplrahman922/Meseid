import type { Tx } from "../../../db/client";
import { batchUpdateSheetValues, clearSheetRange, getSpreadsheetMetadata } from "../../../adapters/google-workspace";
import { findTabBlueprintByName } from "../sheets/finance-blueprints.registry";
import { computeFinanceRowChecksum } from "../tracking/row-checksum.guard";
import type { FinanceTabBlueprint } from "../sheets/finance-sheets.types";
import { appendTrackedRowsBatch } from "./sheet-batch-writer.helper";
import { buildUtangPiutangAgingRows } from "./sheet-matrix-builders.helper";
import {
  assetScheduleFormulaBuilder,
  bukuKasFormulaBuilder,
  evidenceVarianceFormula,
  subledgerRemainingFormula,
} from "./sheet-projection-builders.helper";
import { writeTrackedTabRow, type SheetRowWriterDeps } from "./sheet-row-writer";

async function shouldSyncEntityRow(
  tx: Tx,
  ownerId: string,
  spreadsheetId: string,
  entityType: string,
  entityId: string,
  tabSpec: FinanceTabBlueprint,
  valuesByKey: Record<string, any>
): Promise<boolean> {
  const inputCols = tabSpec.columns.filter((c) => !c.isFormula);
  const checksum = computeFinanceRowChecksum(inputCols.map((c) => valuesByKey[c.key] ?? ""));
  const [existing] = await tx<{ row_checksum: string | null }[]>`
    SELECT row_checksum
    FROM finance_sheet_row_map
    WHERE owner_id = ${ownerId}::uuid
      AND entity_type = ${entityType}
      AND entity_id = ${entityId}::uuid
      AND spreadsheet_id = ${spreadsheetId}
      AND sheet_name = ${tabSpec.title}
    LIMIT 1;
  `;
  return !existing || existing.row_checksum !== checksum;
}

/**
 * Menyinkronkan baris jurnal harian, buku kas, bukti OCR (Template 01) serta utang, piutang,
 * dan aset tetap (Template 02) dari PostgreSQL ke Google Sheets secara inkremental & terlacak.
 */
export async function syncJournalRowsToTemplate01And02(
  tx: Tx,
  accessToken: string,
  ownerId: string,
  fiscalYear: number,
  binding: { sheet_01_id?: string | null; sheet_02_id?: string | null },
  deps: SheetRowWriterDeps = {}
): Promise<{ syncedRows: number }> {
  let syncedRows = 0;

  if (binding.sheet_01_id) {
    const ss01 = binding.sheet_01_id;
    const ss01Meta = await (deps.getSpreadsheetMeta ?? getSpreadsheetMetadata)(accessToken, ss01);
    const cachedSs01 = ss01Meta.ok ? ss01Meta.data : undefined;
    const dataJurnalTab = findTabBlueprintByName("Data_Jurnal")!;
    const bukuKasTab = findTabBlueprintByName("Buku_Kas")!;
    const buktiTab = findTabBlueprintByName("Manajemen_Bukti")!;

    // 1A. Data_Jurnal (batch append cepat agar bebas rate limit 60 req/menit Google Sheets)
    const unsyncedLines = await tx<any[]>`
      SELECT jb.id::text AS line_id, ju.id::text AS journal_id, ju.journal_number,
             to_char(ju.tx_date, 'YYYY-MM-DD') AS tx_date,
             a.code AS account_code, a.name AS account_name, a.is_cash,
             ju.description, COALESCE(jb.memo, '') AS memo,
             jb.debit::float8 AS debit, jb.credit::float8 AS credit,
             COALESCE(ju.channel, 'dashboard') AS channel,
             COALESCE(ju.source, 'manual') AS source,
             ju.kind
      FROM jurnal_baris jb
      JOIN jurnal_umum ju ON ju.id = jb.journal_id
      JOIN accounts a ON a.id = jb.account_id
      WHERE ju.owner_id = ${ownerId}::uuid
        AND EXTRACT(YEAR FROM ju.tx_date) = ${fiscalYear}
        AND NOT EXISTS (
          SELECT 1 FROM finance_sheet_row_map rm
          WHERE rm.owner_id = ${ownerId}::uuid
            AND rm.entity_type = 'journal_line'
            AND rm.entity_id = jb.id
            AND rm.spreadsheet_id = ${ss01}
        )
      ORDER BY ju.tx_date ASC, ju.created_at ASC, jb.debit DESC
      LIMIT 150;
    `;

    const djBatch = await appendTrackedRowsBatch(
      tx,
      accessToken,
      {
        ownerId,
        spreadsheetId: ss01,
        tabSpec: dataJurnalTab,
        entityType: "journal_line",
        cachedSsMeta: cachedSs01,
        items: unsyncedLines.map((ln) => ({
          entityId: ln.line_id,
          journalId: ln.journal_id,
          refCode: ln.journal_number,
          txDate: ln.tx_date,
          valuesByKey: {
            journal_number: ln.journal_number,
            tx_date: ln.tx_date,
            account_code: ln.account_code,
            account_name: ln.account_name,
            description: ln.description,
            memo: ln.memo,
            debit: ln.debit,
            credit: ln.credit,
            channel: ln.channel,
            source: ln.source,
            kind: ln.kind,
          },
        })),
      },
      deps
    );
    syncedRows += djBatch.writtenCount;

    // 1B. Buku_Kas (khusus baris akun kas is_cash = true, batch append cepat + formula running_balance)
    const unsyncedCash = await tx<any[]>`
      SELECT jb.id::text AS line_id, ju.id::text AS journal_id, ju.journal_number,
             to_char(ju.tx_date, 'YYYY-MM-DD') AS tx_date,
             a.code AS account_code, a.name AS account_name,
             ju.description, jb.debit::float8 AS cash_in, jb.credit::float8 AS cash_out,
             COALESCE(ju.channel, 'dashboard') AS channel
      FROM jurnal_baris jb
      JOIN jurnal_umum ju ON ju.id = jb.journal_id
      JOIN accounts a ON a.id = jb.account_id
      WHERE ju.owner_id = ${ownerId}::uuid
        AND EXTRACT(YEAR FROM ju.tx_date) = ${fiscalYear}
        AND a.is_cash = true
        AND NOT EXISTS (
          SELECT 1 FROM finance_sheet_row_map rm
          WHERE rm.owner_id = ${ownerId}::uuid
            AND rm.entity_type = 'cash_entry'
            AND rm.entity_id = jb.id
            AND rm.spreadsheet_id = ${ss01}
        )
      ORDER BY ju.tx_date ASC, ju.created_at ASC
      LIMIT 150;
    `;

    const bkBatch = await appendTrackedRowsBatch(
      tx,
      accessToken,
      {
        ownerId,
        spreadsheetId: ss01,
        tabSpec: bukuKasTab,
        entityType: "cash_entry",
        cachedSsMeta: cachedSs01,
        formulaBuilder: bukuKasFormulaBuilder,
        items: unsyncedCash.map((c) => ({
          entityId: c.line_id,
          journalId: c.journal_id,
          refCode: c.journal_number,
          txDate: c.tx_date,
          valuesByKey: {
            ref_code: c.journal_number,
            tx_date: c.tx_date,
            account_code: c.account_code,
            account_name: c.account_name,
            description: c.description,
            cash_in: c.cash_in,
            cash_out: c.cash_out,
            channel: c.channel,
          },
        })),
      },
      deps
    );
    syncedRows += bkBatch.writtenCount;

    // 1C. Manajemen_Bukti (tambah atau update status audit OCR)
    const evidences = await tx<any[]>`
      SELECT te.id::text AS id, ju.id::text AS journal_id, ju.journal_number,
             to_char(COALESCE(te.receipt_date, ju.tx_date), 'YYYY-MM-DD') AS receipt_date,
             te.evidence_type, COALESCE(te.merchant_name, '') AS merchant_name,
             COALESCE(te.receipt_no, '') AS receipt_no,
             COALESCE((SELECT SUM(jb.debit) FROM jurnal_baris jb WHERE jb.journal_id = ju.id), 0)::float8 AS journal_amount,
             COALESCE(te.receipt_amount, 0)::float8 AS receipt_amount,
             te.verification_status, COALESCE(te.notes, '') AS notes
      FROM transaction_evidences te
      JOIN jurnal_umum ju ON ju.id = te.journal_id
      WHERE te.owner_id = ${ownerId}::uuid
        AND EXTRACT(YEAR FROM ju.tx_date) = ${fiscalYear}
      ORDER BY ju.tx_date ASC, te.created_at ASC
      LIMIT 40;
    `;

    for (const ev of evidences) {
      const values = {
        journal_number: ev.journal_number,
        receipt_date: ev.receipt_date,
        evidence_type: ev.evidence_type,
        merchant_name: ev.merchant_name,
        receipt_no: ev.receipt_no,
        journal_amount: ev.journal_amount,
        receipt_amount: ev.receipt_amount,
        verification_status: ev.verification_status,
        notes: ev.notes,
      };
      if (!(await shouldSyncEntityRow(tx, ownerId, ss01, "evidence", ev.id, buktiTab, values))) {
        continue;
      }
      const res = await writeTrackedTabRow(
        tx,
        accessToken,
        {
          ownerId,
          spreadsheetId: ss01,
          tabSpec: buktiTab,
          entityType: "evidence",
          entityId: ev.id,
          journalId: ev.journal_id,
          refCode: ev.journal_number,
          txDate: ev.receipt_date,
          forceOverwrite: true,
          formulaBuilder: evidenceVarianceFormula,
          valuesByKey: values,
        },
        deps
      );
      if (res.status === "written") syncedRows++;
    }
  }

  if (binding.sheet_02_id) {
    const ss02 = binding.sheet_02_id;
    const utangTab = findTabBlueprintByName("Buku_Utang")!;
    const piutangTab = findTabBlueprintByName("Buku_Piutang")!;
    const asetTab = findTabBlueprintByName("Buku_Aset_Tetap")!;

    const subs = await tx<any[]>`
      SELECT bp.id::text AS id,
             CASE WHEN p.type = 'supplier' THEN 'payable' ELSE 'receivable' END AS direction,
             ju.id::text AS journal_id, ju.journal_number,
             to_char(ju.tx_date, 'YYYY-MM-DD') AS tx_date,
             p.name AS party_name, COALESCE(to_char(bp.due_date, 'YYYY-MM-DD'), '') AS due_date,
             bp.amount::float8 AS amount, bp.settled_amount::float8 AS settled_amount, bp.status
      FROM buku_pembantu bp
      JOIN parties p ON p.id = bp.party_id
      JOIN jurnal_baris jb ON jb.id = bp.journal_line_id
      JOIN jurnal_umum ju ON ju.id = jb.journal_id
      WHERE bp.owner_id = ${ownerId}::uuid
        AND EXTRACT(YEAR FROM ju.tx_date) = ${fiscalYear}
      ORDER BY ju.tx_date ASC
      LIMIT 60;
    `;

    for (const s of subs) {
      const entityType = s.direction === "payable" ? "payable" : "receivable";
      const tabSpec = s.direction === "payable" ? utangTab : piutangTab;
      const values = {
        ref_code: s.journal_number,
        tx_date: s.tx_date,
        party_name: s.party_name,
        due_date: s.due_date,
        amount: s.amount,
        settled_amount: s.settled_amount,
        status: s.status,
      };
      if (!(await shouldSyncEntityRow(tx, ownerId, ss02, entityType, s.id, tabSpec, values))) {
        continue;
      }
      const res = await writeTrackedTabRow(
        tx,
        accessToken,
        {
          ownerId,
          spreadsheetId: ss02,
          tabSpec,
          entityType,
          entityId: s.id,
          journalId: s.journal_id,
          refCode: s.journal_number,
          txDate: s.tx_date,
          forceOverwrite: true,
          formulaBuilder: subledgerRemainingFormula,
          valuesByKey: values,
        },
        deps
      );
      if (res.status === "written") syncedRows++;
    }

    // 2B. Sinkronisasi Aging Schedule gabungan Utang_Piutang
    const agingRows = buildUtangPiutangAgingRows(subs);
    const batchValuesFn = deps.batchUpdateValues ?? batchUpdateSheetValues;
    if (!deps.batchUpdateValues) {
      await clearSheetRange(accessToken, ss02, "'Utang_Piutang'!A6:H500").catch(() => {});
    }
    if (agingRows.length > 0) {
      await batchValuesFn(accessToken, ss02, [{ range: "'Utang_Piutang'!A6", values: agingRows }]);
    }

    const assets = await tx<any[]>`
      SELECT fa.id::text AS id, fa.asset_code, fa.asset_name,
             COALESCE(fa.category, 'Peralatan') AS category,
             COALESCE(a.code, '1201') AS account_code,
             to_char(fa.acquisition_date, 'YYYY-MM-DD') AS acquisition_date,
             fa.acquisition_cost::float8 AS acquisition_cost,
             fa.residual_value::float8 AS residual_value,
             fa.useful_life_months,
             fa.depreciation_method,
             GREATEST(0, (EXTRACT(YEAR FROM age(current_date, fa.acquisition_date)) * 12 + EXTRACT(MONTH FROM age(current_date, fa.acquisition_date))))::integer AS elapsed_months,
             fa.status
      FROM fixed_assets fa
      LEFT JOIN accounts a ON a.id = fa.account_id
      WHERE fa.owner_id = ${ownerId}::uuid
      ORDER BY fa.acquisition_date ASC
      LIMIT 40;
    `;

    for (const ast of assets) {
      const values = {
        asset_code: ast.asset_code,
        asset_name: ast.asset_name,
        category: ast.category,
        account_code: ast.account_code,
        acquisition_date: ast.acquisition_date,
        acquisition_cost: ast.acquisition_cost,
        residual_value: ast.residual_value,
        useful_life_months: ast.useful_life_months,
        depreciation_method: ast.depreciation_method,
        elapsed_months: ast.elapsed_months,
        status: ast.status,
      };
      if (!(await shouldSyncEntityRow(tx, ownerId, ss02, "asset", ast.id, asetTab, values))) {
        continue;
      }
      const res = await writeTrackedTabRow(
        tx,
        accessToken,
        {
          ownerId,
          spreadsheetId: ss02,
          tabSpec: asetTab,
          entityType: "asset",
          entityId: ast.id,
          refCode: ast.asset_code,
          txDate: ast.acquisition_date,
          forceOverwrite: true,
          formulaBuilder: assetScheduleFormulaBuilder,
          valuesByKey: values,
        },
        deps
      );
      if (res.status === "written") syncedRows++;
    }
  }

  return { syncedRows };
}
