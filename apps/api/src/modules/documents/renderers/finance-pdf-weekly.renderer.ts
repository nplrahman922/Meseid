import type { ExportFinanceDocumentInput } from "../dokumen.types";
import type { FinanceExportSnapshot } from "./finance-export-data.loader";
import {
  A4_PORTRAIT,
  createMonochromePdfContext,
  drawCenteredBanner,
  drawGridTable,
  drawSignatureBlock,
  formatAccountingRp,
  type TableRowData,
} from "./pdf-layout.helper";

/**
 * Renderer PDF Mingguan (`weekly`) — A4 Portrait: Matriks 7 Hari (Sen s.d. Min) Laba Rugi & Arus Kas.
 */
export async function renderWeeklyFinancePdf(
  snap: FinanceExportSnapshot,
  opts: ExportFinanceDocumentInput
): Promise<Uint8Array> {
  const ctx = await createMonochromePdfContext();
  const page = ctx.doc.addPage(A4_PORTRAIT);

  const y = drawCenteredBanner(page, ctx, {
    businessName: snap.businessName,
    subtitleLine: [snap.businessAddress, snap.npwp ? `NPWP: ${snap.npwp}` : null].filter(Boolean).join(" | "),
    reportTitle: "LAPORAN LABA RUGI & KAS MINGGUAN (MATRIKS 7 HARI)",
    periodLabel: `Periode: ${snap.periodStart} s.d. ${snap.periodEnd}`,
  });

  const accByCode = new Map<string, { name: string; type: string; days: number[] }>();
  for (const row of snap.incomeCurrent) {
    accByCode.set(row.account_code, { name: row.account_name, type: row.account_type, days: Array(7).fill(0) });
  }
  const cashInDays = Array(7).fill(0);
  const cashOutDays = Array(7).fill(0);

  for (const ln of snap.journalLines) {
    const d = new Date(`${ln.tx_date}T00:00:00Z`);
    const isoDayIdx = (d.getUTCDay() + 6) % 7; // Mon=0 .. Sun=6
    const entry = accByCode.get(ln.account_code);
    if (entry) {
      const delta = entry.type === "revenue" ? ln.credit - ln.debit : ln.debit - ln.credit;
      entry.days[isoDayIdx] += delta;
    }
  }
  for (const c of snap.cashBookRows) {
    const isoDayIdx = (new Date(`${c.tx_date}T00:00:00Z`).getUTCDay() + 6) % 7;
    cashInDays[isoDayIdx] += c.cash_in;
    cashOutDays[isoDayIdx] += c.cash_out;
  }

  const rows: TableRowData[] = [];
  const revTotals = Array(7).fill(0);
  const expTotals = Array(7).fill(0);

  for (const [code, item] of accByCode.entries()) {
    const total = item.days.reduce((a, b) => a + b, 0);
    if (!opts.includeZeroAccounts && total === 0) continue;
    item.days.forEach((v, i) => {
      if (item.type === "revenue") revTotals[i] += v;
      else expTotals[i] += v;
    });
    rows.push({
      cells: [code, item.name, ...item.days.map(formatAccountingRp), formatAccountingRp(total)],
    });
  }

  const netDays = revTotals.map((r, i) => r - expTotals[i]);
  rows.push({
    cells: [
      "",
      "LABA (RUGI) MINGGUAN",
      ...netDays.map(formatAccountingRp),
      formatAccountingRp(netDays.reduce((a, b) => a + b, 0)),
    ],
    isTotal: true,
  });
  rows.push({
    cells: [
      "",
      "Arus Kas Masuk",
      ...cashInDays.map(formatAccountingRp),
      formatAccountingRp(cashInDays.reduce((a, b) => a + b, 0)),
    ],
  });
  rows.push({
    cells: [
      "",
      "Arus Kas Keluar",
      ...cashOutDays.map((v) => formatAccountingRp(-v)),
      formatAccountingRp(-cashOutDays.reduce((a, b) => a + b, 0)),
    ],
  });

  const endTable = drawGridTable(
    ctx,
    page,
    A4_PORTRAIT,
    y,
    [
      { header: "Kode", width: 34 },
      { header: "Nama Akun", width: 109 },
      { header: "Sen", width: 46, align: "right" },
      { header: "Sel", width: 46, align: "right" },
      { header: "Rab", width: 46, align: "right" },
      { header: "Kam", width: 46, align: "right" },
      { header: "Jum", width: 46, align: "right" },
      { header: "Sab", width: 46, align: "right" },
      { header: "Min", width: 46, align: "right" },
      { header: "Total", width: 66, align: "right" },
    ],
    rows
  );

  drawSignatureBlock(ctx, endTable.page, A4_PORTRAIT, endTable.y, {
    cityName: opts.cityName || snap.city || "Indonesia",
    printDate: snap.periodEnd,
    preparedBy: opts.preparedBy || "Bagian Keuangan",
    approvedBy: opts.approvedBy || "Pemilik Usaha",
    note: opts.ownerNote,
  });

  return await ctx.doc.save();
}
