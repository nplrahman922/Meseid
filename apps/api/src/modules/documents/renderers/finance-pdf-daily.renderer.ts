import type { ExportFinanceDocumentInput } from "../dokumen.types";
import type { FinanceExportSnapshot } from "./finance-export-data.loader";
import {
  A4_PORTRAIT,
  createMonochromePdfContext,
  drawCenteredBanner,
  drawGridTable,
  drawSignatureBlock,
  formatAccountingRp,
} from "./pdf-layout.helper";

/**
 * Renderer PDF Harian (`daily`) — A4 Portrait: Ringkasan Kas Harian + Rincian Jurnal Transaksi.
 */
export async function renderDailyFinancePdf(
  snap: FinanceExportSnapshot,
  opts: ExportFinanceDocumentInput
): Promise<Uint8Array> {
  const ctx = await createMonochromePdfContext();
  let page = ctx.doc.addPage(A4_PORTRAIT);

  let y = drawCenteredBanner(page, ctx, {
    businessName: snap.businessName,
    subtitleLine: [snap.businessAddress, snap.npwp ? `NPWP: ${snap.npwp}` : null].filter(Boolean).join(" | "),
    reportTitle: "LAPORAN TRANSAKSI & KAS HARIAN",
    periodLabel: `Tanggal: ${snap.periodStart} s.d. ${snap.periodEnd}`,
  });

  const totalCashIn = snap.cashBookRows.reduce((s, r) => s + r.cash_in, 0);
  const totalCashOut = snap.cashBookRows.reduce((s, r) => s + r.cash_out, 0);
  const endingCash = snap.openingCashBalance + totalCashIn - totalCashOut;

  const summaryTable = drawGridTable(
    ctx,
    page,
    A4_PORTRAIT,
    y,
    [
      { header: "Posisi Arus Kas", width: 350, align: "left" },
      { header: "Nominal (Rp)", width: 181, align: "right" },
    ],
    [
      { cells: ["Saldo Awal Hari", formatAccountingRp(snap.openingCashBalance)] },
      { cells: ["Total Penerimaan Kas (+)", formatAccountingRp(totalCashIn)] },
      { cells: ["Total Pengeluaran Kas (-)", formatAccountingRp(-totalCashOut)] },
      { cells: ["Saldo Akhir Kas", formatAccountingRp(endingCash)], isTotal: true },
    ],
    "I. RINGKASAN POSISI KAS"
  );

  page = summaryTable.page;
  y = summaryTable.y;

  const journalRows = snap.journalLines.map((ln, idx) => ({
    cells: [
      String(idx + 1),
      ln.journal_number,
      ln.account_code,
      ln.account_name,
      ln.description,
      formatAccountingRp(ln.debit),
      formatAccountingRp(ln.credit),
    ],
  }));
  const sumDebit = snap.journalLines.reduce((s, l) => s + l.debit, 0);
  const sumCredit = snap.journalLines.reduce((s, l) => s + l.credit, 0);
  journalRows.push({
    cells: ["", "", "", "TOTAL MUTASI HARIAN", "", formatAccountingRp(sumDebit), formatAccountingRp(sumCredit)],
    isTotal: true,
  } as any);

  const detailTable = drawGridTable(
    ctx,
    page,
    A4_PORTRAIT,
    y,
    [
      { header: "No", width: 26, align: "left" },
      { header: "No. Jurnal", width: 88, align: "left" },
      { header: "Kode", width: 42, align: "left" },
      { header: "Nama Akun", width: 105, align: "left" },
      { header: "Uraian Transaksi", width: 130, align: "left" },
      { header: "Debit (Rp)", width: 70, align: "right" },
      { header: "Kredit (Rp)", width: 70, align: "right" },
    ],
    journalRows,
    "II. RINCIAN JURNAL & TRANSAKSI"
  );

  drawSignatureBlock(ctx, detailTable.page, A4_PORTRAIT, detailTable.y, {
    cityName: opts.cityName || snap.city || "Indonesia",
    printDate: snap.periodEnd,
    preparedBy: opts.preparedBy || "Bagian Keuangan",
    approvedBy: opts.approvedBy || "Pemilik Usaha",
    note: opts.ownerNote,
  });

  return await ctx.doc.save();
}
