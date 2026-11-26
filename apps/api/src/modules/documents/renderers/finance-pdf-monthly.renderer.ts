import type { ExportFinanceDocumentInput } from "../dokumen.types";
import type { FinanceExportSnapshot } from "./finance-export-data.loader";
import {
  A4_PORTRAIT,
  createMonochromePdfContext,
  drawCenteredBanner,
  drawGridTable,
  drawPageNumbers,
  drawSignatureBlock,
  formatAccountingRp,
  sanitizePdfText,
  type TableRowData,
} from "./pdf-layout.helper";

function formatPctDelta(cur: number, prev: number): string {
  if (prev === 0) return "-";
  // Perubahan tanda (rugi -> laba atau laba -> rugi) tidak bermakna bila dinyatakan sebagai % biasa
  if ((prev < 0 && cur > 0) || (prev > 0 && cur < 0)) return "N/A";
  const pct = ((cur - prev) / Math.abs(prev)) * 100;
  return `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`;
}

/**
 * Renderer PDF Bulanan Komparatif (`monthly`) — A4 Portrait:
 * Laba Rugi (dikelompokkan Pendapatan vs Beban), Neraca (Aset -> Kewajiban -> Ekuitas + catatan 3900-LABA),
 * serta Ringkasan Arus Kas & Utang/Piutang aktif.
 */
export async function renderMonthlyFinancePdf(
  snap: FinanceExportSnapshot,
  opts: ExportFinanceDocumentInput
): Promise<Uint8Array> {
  const ctx = await createMonochromePdfContext();
  const subtitle = [snap.businessAddress, snap.npwp ? `NPWP: ${snap.npwp}` : null].filter(Boolean).join(" | ");

  // Halaman 1: Laba Rugi Komparatif (Dipisah Pendapatan vs Beban)
  const p1 = ctx.doc.addPage(A4_PORTRAIT);
  const y1 = drawCenteredBanner(p1, ctx, {
    businessName: snap.businessName,
    subtitleLine: subtitle,
    reportTitle: "LAPORAN LABA RUGI KOMPARATIF",
    periodLabel: `Periode: ${snap.periodStart} s.d. ${snap.periodEnd} vs ${snap.prevPeriodStart} s.d. ${snap.prevPeriodEnd}`,
  });

  const prevIncMap = new Map(snap.incomePrevious.map((r) => [r.account_code, r.amount]));
  const revItems = snap.incomeCurrent.filter((r) => r.account_type === "revenue");
  const expItems = snap.incomeCurrent.filter((r) => r.account_type !== "revenue");

  const incRows: TableRowData[] = [{ cells: ["", "PENDAPATAN", "", "", "", ""], isSection: true }];
  let revCur = 0;
  let revPrev = 0;
  for (const r of revItems) {
    const prev = prevIncMap.get(r.account_code) || 0;
    revCur += r.amount;
    revPrev += prev;
    if (!opts.includeZeroAccounts && r.amount === 0 && prev === 0) continue;
    incRows.push({
      cells: [r.account_code, r.account_name, formatAccountingRp(r.amount), formatAccountingRp(prev), formatAccountingRp(r.amount - prev), formatPctDelta(r.amount, prev)],
    });
  }
  incRows.push({
    cells: ["", "Subtotal Pendapatan", formatAccountingRp(revCur), formatAccountingRp(revPrev), formatAccountingRp(revCur - revPrev), formatPctDelta(revCur, revPrev)],
    isTotal: true,
  });

  incRows.push({ cells: ["", "BEBAN OPERASIONAL", "", "", "", ""], isSection: true });
  let expCur = 0;
  let expPrev = 0;
  for (const r of expItems) {
    const prev = prevIncMap.get(r.account_code) || 0;
    expCur += r.amount;
    expPrev += prev;
    if (!opts.includeZeroAccounts && r.amount === 0 && prev === 0) continue;
    incRows.push({
      cells: [r.account_code, r.account_name, formatAccountingRp(r.amount), formatAccountingRp(prev), formatAccountingRp(r.amount - prev), formatPctDelta(r.amount, prev)],
    });
  }
  incRows.push({
    cells: ["", "Subtotal Beban Operasional", formatAccountingRp(expCur), formatAccountingRp(expPrev), formatAccountingRp(expCur - expPrev), formatPctDelta(expCur, expPrev)],
    isTotal: true,
  });

  const netCur = revCur - expCur;
  const netPrev = revPrev - expPrev;
  incRows.push({
    cells: ["", "LABA (RUGI) BERSIH", formatAccountingRp(netCur), formatAccountingRp(netPrev), formatAccountingRp(netCur - netPrev), formatPctDelta(netCur, netPrev)],
    isTotal: true,
  });

  const endInc = drawGridTable(
    ctx,
    p1,
    A4_PORTRAIT,
    y1,
    [
      { header: "Kode", width: 52 },
      { header: "Keterangan Akun", width: 205 },
      { header: "Periode Ini (Rp)", width: 85, align: "right" },
      { header: "Periode Lalu (Rp)", width: 85, align: "right" },
      { header: "Selisih (Rp)", width: 64, align: "right" },
      { header: "%", width: 40, align: "right" },
    ],
    incRows,
    "I. IKHTISAR LABA RUGI"
  );

  // Ringkasan Arus Kas Bulan Ini di bawah Laba Rugi (Halaman 1)
  const totalCashIn = snap.cashBookRows.reduce((s, r) => s + r.cash_in, 0);
  const totalCashOut = snap.cashBookRows.reduce((s, r) => s + r.cash_out, 0);
  const endingCash = snap.openingCashBalance + totalCashIn - totalCashOut;
  drawGridTable(
    ctx,
    endInc.page,
    A4_PORTRAIT,
    endInc.y,
    [
      { header: "Komponen Arus Kas & Bank", width: 356, align: "left" },
      { header: "Nominal (Rp)", width: 175, align: "right" },
    ],
    [
      { cells: ["Saldo Awal Kas & Bank (Sebelum Periode)", formatAccountingRp(snap.openingCashBalance)] },
      { cells: ["Total Penerimaan Kas & Bank (+)", formatAccountingRp(totalCashIn)] },
      { cells: ["Total Pengeluaran Kas & Bank (-)", formatAccountingRp(-totalCashOut)] },
      { cells: ["Saldo Akhir Kas & Bank (Per " + snap.periodEnd + ")", formatAccountingRp(endingCash)], isTotal: true },
    ],
    "II. RINGKASAN ARUS KAS PERIODE INI"
  );

  // Halaman 2: Neraca Terkelompok (Aset -> Kewajiban -> Ekuitas)
  const p2 = ctx.doc.addPage(A4_PORTRAIT);
  const y2 = drawCenteredBanner(p2, ctx, {
    businessName: snap.businessName,
    subtitleLine: subtitle,
    reportTitle: "LAPORAN POSISI KEUANGAN (NERACA)",
    periodLabel: `Per ${snap.periodEnd} dibandingkan Per ${snap.prevPeriodEnd}`,
  });

  const prevBsMap = new Map(snap.balancePrevious.map((r) => [r.account_code, r.amount]));
  const sortByCode = <T extends { account_code: string }>(arr: T[]) =>
    [...arr].sort((a, b) => a.account_code.localeCompare(b.account_code));
  const assets = sortByCode(snap.balanceCurrent.filter((r) => r.account_type === "asset"));
  const liabilities = sortByCode(snap.balanceCurrent.filter((r) => r.account_type === "liability"));
  const equities = sortByCode(snap.balanceCurrent.filter((r) => r.account_type === "equity"));

  const bsRows: TableRowData[] = [];
  const pushGroup = (label: string, rows: typeof assets, totalLabel: string) => {
    bsRows.push({ cells: ["", label, "", "", ""], isSection: true });
    let curSum = 0;
    let prevSum = 0;
    for (const r of rows) {
      const prev = prevBsMap.get(r.account_code) || 0;
      curSum += r.amount;
      prevSum += prev;
      if (!opts.includeZeroAccounts && r.amount === 0 && prev === 0) continue;
      bsRows.push({
        cells: [r.account_code, r.account_name, formatAccountingRp(r.amount), formatAccountingRp(prev), formatAccountingRp(r.amount - prev)],
      });
    }
    bsRows.push({
      cells: ["", totalLabel, formatAccountingRp(curSum), formatAccountingRp(prevSum), formatAccountingRp(curSum - prevSum)],
      isTotal: true,
    });
    return { curSum, prevSum };
  };

  pushGroup("ASET", assets, "TOTAL ASET");
  const liabSum = pushGroup("KEWAJIBAN / UTANG", liabilities, "Subtotal Kewajiban");
  const eqSum = pushGroup("EKUITAS / MODAL", equities, "Subtotal Ekuitas");
  const totLeCur = liabSum.curSum + eqSum.curSum;
  const totLePrev = liabSum.prevSum + eqSum.prevSum;

  bsRows.push({
    cells: ["", "TOTAL KEWAJIBAN & EKUITAS", formatAccountingRp(totLeCur), formatAccountingRp(totLePrev), formatAccountingRp(totLeCur - totLePrev)],
    isTotal: true,
  });

  const endBs = drawGridTable(
    ctx,
    p2,
    A4_PORTRAIT,
    y2,
    [
      { header: "Kode", width: 58 },
      { header: "Pos Aset / Kewajiban & Ekuitas", width: 215 },
      { header: `Per ${snap.periodEnd}`, width: 92, align: "right" },
      { header: `Per ${snap.prevPeriodEnd}`, width: 92, align: "right" },
      { header: "Selisih (Rp)", width: 74, align: "right" },
    ],
    bsRows
  );

  // Catatan penjelasan 3900-LABA agar owner tidak salah paham dengan Laba Bulan Ini
  let nextY = endBs.y;
  let nextPage = endBs.page;
  nextPage.drawText(
    sanitizePdfText("* Catatan 3900-LABA: mencerminkan akumulasi laba/rugi bersih kumulatif s.d. tanggal neraca (bukan periode 1 bulan saja)."),
    { x: 32, y: nextY + 4, size: 7.5, font: ctx.fontRegular }
  );
  nextY -= 16;

  // Lampiran ringkas Utang/Piutang yang masih berjalan (> 0)
  const openSubs = snap.subledgers.filter((s) => s.outstanding_amount > 0).slice(0, 8);
  if (openSubs.length > 0) {
    const subTable = drawGridTable(
      ctx,
      nextPage,
      A4_PORTRAIT,
      nextY,
      [
        { header: "No. Jurnal", width: 92 },
        { header: "Pihak / Kreditur / Pelanggan", width: 170 },
        { header: "Jenis", width: 65 },
        { header: "Jatuh Tempo", width: 88 },
        { header: "Sisa Saldo (Rp)", width: 116, align: "right" },
      ],
      openSubs.map((s) => ({
        cells: [
          s.journal_number,
          s.party_name,
          s.party_type === "supplier" ? "Utang" : "Piutang",
          s.due_date || "-",
          formatAccountingRp(s.outstanding_amount),
        ],
      })),
      "RINGKASAN UTANG & PIUTANG BERJALAN"
    );
    nextPage = subTable.page;
    nextY = subTable.y;
  }

  drawSignatureBlock(ctx, nextPage, A4_PORTRAIT, nextY, {
    cityName: opts.cityName || snap.city || "Indonesia",
    printDate: snap.periodEnd,
    preparedBy: opts.preparedBy || "Bagian Keuangan",
    approvedBy: opts.approvedBy || "Pemilik Usaha",
    note: opts.ownerNote,
  });

  drawPageNumbers(ctx);
  return await ctx.doc.save();
}
