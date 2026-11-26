import type { ExportFinanceDocumentInput } from "../dokumen.types";
import type { FinanceExportSnapshot } from "./finance-export-data.loader";
import {
  A4_LANDSCAPE,
  A4_PORTRAIT,
  createMonochromePdfContext,
  drawCenteredBanner,
  drawGridTable,
  drawSignatureBlock,
  formatAccountingRp,
  type TableRowData,
} from "./pdf-layout.helper";

/**
 * Renderer PDF Tahunan (`annual`) — A4 Landscape Matriks 12 Bulan + A4 Portrait Neraca & Aging Utang/Piutang.
 */
export async function renderAnnualFinancePdf(
  snap: FinanceExportSnapshot,
  opts: ExportFinanceDocumentInput
): Promise<Uint8Array> {
  const ctx = await createMonochromePdfContext();
  const p1 = ctx.doc.addPage(A4_LANDSCAPE);
  const y1 = drawCenteredBanner(p1, ctx, {
    businessName: snap.businessName,
    subtitleLine: [snap.businessAddress, snap.npwp ? `NPWP: ${snap.npwp}` : null].filter(Boolean).join(" | "),
    reportTitle: "MATRIKS KINERJA LABA RUGI TAHUNAN (12 BULAN)",
    periodLabel: `Tahun Buku: ${snap.periodStart} s.d. ${snap.periodEnd}`,
  });

  const matrix = new Map<string, { name: string; type: string; m: number[] }>();
  for (const r of snap.incomeCurrent) {
    matrix.set(r.account_code, { name: r.account_name, type: r.account_type, m: Array(12).fill(0) });
  }
  for (const ln of snap.journalLines) {
    const entry = matrix.get(ln.account_code);
    if (!entry) continue;
    const monthIdx = Math.max(0, Math.min(11, Number(ln.tx_date.slice(5, 7)) - 1));
    entry.m[monthIdx] += entry.type === "revenue" ? ln.credit - ln.debit : ln.debit - ln.credit;
  }

  const annualRows: TableRowData[] = [];
  const netMonths = Array(12).fill(0);
  for (const [code, item] of matrix.entries()) {
    const sum = item.m.reduce((a, b) => a + b, 0);
    item.m.forEach((v, i) => {
      netMonths[i] += item.type === "revenue" ? v : -v;
    });
    if (!opts.includeZeroAccounts && sum === 0) continue;
    annualRows.push({
      cells: [code, item.name, ...item.m.map(formatAccountingRp), formatAccountingRp(sum)],
    });
  }
  annualRows.push({
    cells: [
      "",
      "LABA (RUGI) BERSIH",
      ...netMonths.map(formatAccountingRp),
      formatAccountingRp(netMonths.reduce((a, b) => a + b, 0)),
    ],
    isTotal: true,
  });

  drawGridTable(
    ctx,
    p1,
    A4_LANDSCAPE,
    y1,
    [
      { header: "Kode", width: 34 },
      { header: "Nama Akun", width: 120 },
      ...["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"].map(
        (m) => ({ header: m, width: 47, align: "right" as const })
      ),
      { header: "Total FY", width: 59, align: "right" },
    ],
    annualRows
  );

  // Halaman 2 (A4 Portrait): Neraca Tahunan + Ringkasan Aging Utang/Piutang
  const p2 = ctx.doc.addPage(A4_PORTRAIT);
  const y2 = drawCenteredBanner(p2, ctx, {
    businessName: snap.businessName,
    subtitleLine: [snap.businessAddress, snap.npwp ? `NPWP: ${snap.npwp}` : null].filter(Boolean).join(" | "),
    reportTitle: "NERACA TAHUNAN & LAMPIRAN UTANG/PIUTANG",
    periodLabel: `Posisi Per ${snap.periodEnd}`,
  });

  const bsRows: TableRowData[] = snap.balanceCurrent
    .filter((r) => opts.includeZeroAccounts || r.amount !== 0)
    .map((r) => ({ cells: [r.account_code, r.account_name, r.account_type.toUpperCase(), formatAccountingRp(r.amount)] }));

  const totalAssets = snap.balanceCurrent.filter((r) => r.account_type === "asset").reduce((s, r) => s + r.amount, 0);
  const totalLiabEq = snap.balanceCurrent.filter((r) => r.account_type !== "asset").reduce((s, r) => s + r.amount, 0);
  bsRows.push(
    { cells: ["", "TOTAL ASET", "", formatAccountingRp(totalAssets)], isTotal: true },
    { cells: ["", "TOTAL KEWAJIBAN & EKUITAS", "", formatAccountingRp(totalLiabEq)], isTotal: true }
  );

  const afterBs = drawGridTable(
    ctx,
    p2,
    A4_PORTRAIT,
    y2,
    [
      { header: "Kode", width: 56 },
      { header: "Pos Neraca", width: 265 },
      { header: "Kelompok", width: 90 },
      { header: "Saldo (Rp)", width: 120, align: "right" },
    ],
    bsRows,
    "I. NERACA AKHIR TAHUN"
  );

  const subRows: TableRowData[] = snap.subledgers.slice(0, 40).map((s) => ({
    cells: [
      s.journal_number,
      s.party_name,
      s.party_type === "supplier" ? "Utang" : "Piutang",
      s.due_date || "-",
      s.aging_bucket,
      formatAccountingRp(s.outstanding_amount),
    ],
  }));

  const endTable =
    subRows.length > 0
      ? drawGridTable(
          ctx,
          afterBs.page,
          A4_PORTRAIT,
          afterBs.y,
          [
            { header: "No. Jurnal", width: 90 },
            { header: "Pihak", width: 145 },
            { header: "Jenis", width: 56 },
            { header: "Jatuh Tempo", width: 75 },
            { header: "Umur", width: 65 },
            { header: "Sisa (Rp)", width: 100, align: "right" },
          ],
          subRows,
          "II. LAMPIRAN SUBLEDGER UTANG & PIUTANG"
        )
      : afterBs;

  drawSignatureBlock(ctx, endTable.page, A4_PORTRAIT, endTable.y, {
    cityName: opts.cityName || snap.city || "Indonesia",
    printDate: snap.periodEnd,
    preparedBy: opts.preparedBy || "Bagian Keuangan",
    approvedBy: opts.approvedBy || "Pemilik Usaha",
    note: opts.ownerNote,
  });

  return await ctx.doc.save();
}
