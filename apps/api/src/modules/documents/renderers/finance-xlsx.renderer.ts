import ExcelJS from "exceljs";
import type { FinanceExportSnapshot } from "./finance-export-data.loader";

const RP_FMT = '#,##0;(#,##0);"-"';
const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

function setupTab(
  wb: ExcelJS.Workbook,
  title: string,
  subtitle: string,
  headers: string[],
  rows: Array<Array<string | number | { formula: string }>>,
  numericCols: number[]
) {
  const ws = wb.addWorksheet(title, { views: [{ state: "frozen", ySplit: 5 }] });
  ws.getCell("A1").value = subtitle;
  ws.getCell("A1").font = { bold: true, size: 11 };
  ws.getCell("A2").value = "Disajikan dalam Rupiah (Rp) — Kertas Kerja Akuntansi SAK EMKM (Tanpa Merged Cells)";

  const mediumBorder = { style: "medium" as const, color: { argb: "FF1E293B" } };
  const thinBorder = { style: "thin" as const, color: { argb: "FF94A3B8" } };

  const headerRow = ws.getRow(5);
  headerRow.height = 24;
  headers.forEach((h, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = h;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF334155" } };
    cell.alignment = { vertical: "middle", horizontal: numericCols.includes(idx + 1) ? "right" : "left", wrapText: true };
    cell.border = { top: mediumBorder, bottom: mediumBorder, left: thinBorder, right: thinBorder };
    ws.getColumn(idx + 1).width = Math.max(16, Math.min(36, h.length + 10));
  });

  rows.forEach((r, rIdx) => {
    const row = ws.getRow(6 + rIdx);
    const isAlt = rIdx % 2 === 1;
    const isLast = rIdx === rows.length - 1;
    r.forEach((val, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = val as any;
      if (isAlt) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
      }
      cell.border = {
        top: thinBorder,
        bottom: isLast ? mediumBorder : thinBorder,
        left: cIdx === 0 ? mediumBorder : thinBorder,
        right: cIdx === headers.length - 1 ? mediumBorder : thinBorder,
      };
      if (numericCols.includes(cIdx + 1)) {
        cell.numFmt = RP_FMT;
      }
    });
  });

  return ws;
}

/**
 * Merender workbook Excel (`.xlsx`) 15 tab lengkap tanpa merged cells (header Row 5 & rumus hidup)
 * sesuai spesifikasi `rancangan-template-excel-keuangan.md`.
 */
export async function renderFinanceXlsxReport(
  snap: FinanceExportSnapshot
): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Meseid Accounting Engine";
  wb.created = new Date();

  const label = `${snap.businessName} (${snap.periodStart} s.d. ${snap.periodEnd})`;

  // 1. Buku_Kas
  const kasRows: any[][] = snap.cashBookRows.map((c, idx) => {
    const r = 6 + idx;
    const balFormula = idx === 0 ? `${snap.openingCashBalance}+F6-G6` : `H${r - 1}+F${r}-G${r}`;
    return [c.journal_number || "", c.tx_date, c.cash_account_code, c.cash_account_name, c.description, c.cash_in, c.cash_out, { formula: balFormula }];
  });
  if (kasRows.length > 0) {
    const endR = 5 + kasRows.length;
    kasRows.push(["", "", "", "", "TOTAL ARUS KAS", { formula: `SUM(F6:F${endR})` }, { formula: `SUM(G6:G${endR})` }, { formula: `H${endR}` }]);
  }
  setupTab(wb, "Buku_Kas", `Buku Kas Harian - ${label}`, ["No. Jurnal", "Tanggal", "Kode Akun", "Nama Akun Kas", "Keterangan", "Kas Masuk (Rp)", "Kas Keluar (Rp)", "Saldo Gabungan (Rp)"], kasRows, [6, 7, 8]);

  // 2. Matriks_Mingguan
  const wkMap = new Map<string, { name: string; days: number[] }>();
  snap.journalLines.forEach((ln) => {
    if (!ln.account_code.startsWith("4") && !ln.account_code.startsWith("5") && !ln.account_code.startsWith("6")) return;
    const item = wkMap.get(ln.account_code) || { name: ln.account_name, days: Array(7).fill(0) };
    const idx = (new Date(`${ln.tx_date}T00:00:00Z`).getUTCDay() + 6) % 7;
    item.days[idx] += ln.account_code.startsWith("4") ? ln.credit - ln.debit : ln.debit - ln.credit;
    wkMap.set(ln.account_code, item);
  });
  const wkRows: any[][] = Array.from(wkMap.entries()).map(([code, v], i) => {
    const r = 6 + i;
    return [code, v.name, ...v.days, { formula: `SUM(C${r}:I${r})` }];
  });
  setupTab(wb, "Matriks_Mingguan", `Matriks Mingguan - ${label}`, ["Kode", "Nama Akun", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min", "Total Minggu (Rp)"], wkRows, [3, 4, 5, 6, 7, 8, 9, 10]);

  // 3. Pendapatan_Bulanan
  const revLines = snap.journalLines.filter((l) => l.account_code.startsWith("4"));
  const revRows: any[][] = revLines.map((l) => [l.tx_date, l.journal_number, l.account_code, l.account_name, l.channel, l.description, l.credit - l.debit]);
  setupTab(wb, "Pendapatan_Bulanan", `Pendapatan Bulanan - ${label}`, ["Tanggal", "No. Jurnal", "Kode Akun", "Nama Akun", "Kanal", "Keterangan", "Nominal (Rp)"], revRows, [7]);

  // 4. Bulanan_Komparatif
  const prevInc = new Map(snap.incomePrevious.map((p) => [p.account_code, p.amount]));
  const compRows: any[][] = snap.incomeCurrent.map((cur, idx) => {
    const r = 6 + idx;
    const prev = prevInc.get(cur.account_code) || 0;
    return [cur.account_code, cur.account_name, cur.amount, prev, { formula: `C${r}-D${r}` }, { formula: `IF(D${r}=0,0,(C${r}-D${r})/ABS(D${r}))` }];
  });
  setupTab(wb, "Bulanan_Komparatif", `Laporan Komparatif - ${label}`, ["Kode", "Pos Laporan", "Periode Ini (Rp)", "Periode Lalu (Rp)", "Selisih (Rp)", "Perubahan (%)"], compRows, [3, 4, 5]);

  // 5. Analisis_DER
  const derRows: any[][] = snap.ratios
    ? [[`${snap.periodStart}..${snap.periodEnd}`, snap.ratios.total_liabilities, { formula: "IF(D6=0,0,ROUND(B6/D6,2))" }, snap.ratios.total_equity, snap.ratios.der_health_status]]
    : [];
  setupTab(wb, "Analisis_DER", `Analisis DER - ${label}`, ["Periode", "Total Kewajiban (Rp)", "Rasio DER", "Total Ekuitas (Rp)", "Kategori Kesehatan"], derRows, [2, 4]);

  // 6. Tahunan_12_Bulan
  const yrMap = new Map<string, { name: string; m: number[] }>();
  snap.journalLines.forEach((ln) => {
    if (!ln.account_code.startsWith("4") && !ln.account_code.startsWith("5") && !ln.account_code.startsWith("6")) return;
    const item = yrMap.get(ln.account_code) || { name: ln.account_name, m: Array(12).fill(0) };
    const mIdx = Math.max(0, Math.min(11, Number(ln.tx_date.slice(5, 7)) - 1));
    item.m[mIdx] += ln.account_code.startsWith("4") ? ln.credit - ln.debit : ln.debit - ln.credit;
    yrMap.set(ln.account_code, item);
  });
  const yrRows: any[][] = Array.from(yrMap.entries()).map(([code, v], i) => {
    const r = 6 + i;
    return [code, v.name, ...v.m, { formula: `SUM(C${r}:N${r})` }];
  });
  setupTab(wb, "Tahunan_12_Bulan", `Rekap 12 Bulan - ${label}`, ["Kode", "Nama Akun", "Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des", "Total FY"], yrRows, [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);

  // 7. Buku_Besar
  const bbRows = snap.journalLines.map((l) => [l.tx_date, l.account_code, l.account_name, l.description, l.debit, l.credit, l.debit - l.credit]);
  setupTab(wb, "Buku_Besar", `Buku Besar - ${label}`, ["Tanggal", "Kode Akun", "Nama Akun", "Uraian", "Debit (Rp)", "Kredit (Rp)", "Mutasi Netto (Rp)"], bbRows, [5, 6, 7]);

  // 8, 9, 10. Buku_Utang, Buku_Piutang, Utang_Piutang
  const utangRows = snap.subledgers.filter((s) => s.party_type === "supplier").map((s, i) => [s.journal_number, s.tx_date, s.party_name, s.due_date || "", s.amount, s.settled_amount, { formula: `E${6 + i}-F${6 + i}` }, s.status]);
  setupTab(wb, "Buku_Utang", `Buku Utang - ${label}`, ["No. Jurnal", "Tanggal", "Pemasok", "Jatuh Tempo", "Tagihan (Rp)", "Dibayar (Rp)", "Saldo (Rp)", "Status"], utangRows, [5, 6, 7]);

  const piutangRows = snap.subledgers.filter((s) => s.party_type === "customer").map((s, i) => [s.journal_number, s.tx_date, s.party_name, s.due_date || "", s.amount, s.settled_amount, { formula: `E${6 + i}-F${6 + i}` }, s.status]);
  setupTab(wb, "Buku_Piutang", `Buku Piutang - ${label}`, ["No. Jurnal", "Tanggal", "Pelanggan", "Jatuh Tempo", "Tagihan (Rp)", "Diterima (Rp)", "Saldo (Rp)", "Status"], piutangRows, [5, 6, 7]);

  const agingRows = snap.subledgers.map((s) => [s.party_name, s.party_type === "supplier" ? "Utang" : "Piutang", s.due_date || "", s.aging_bucket, s.outstanding_amount, s.status]);
  setupTab(wb, "Utang_Piutang", `Aging Utang & Piutang - ${label}`, ["Nama Pihak", "Kategori", "Jatuh Tempo", "Bucket Umur", "Sisa Tagihan (Rp)", "Status"], agingRows, [5]);

  // 11. Buku_Aset_Tetap
  const assetRows = snap.assets.map((a, i) => {
    const r = 6 + i;
    return [a.asset_code, a.asset_name, a.category, a.acquisition_date, a.acquisition_cost, a.residual_value, a.useful_life_months, { formula: `ROUND((E${r}-F${r})/G${r},0)` }, a.accumulated_depreciation, { formula: `E${r}-I${r}` }, a.status];
  });
  setupTab(wb, "Buku_Aset_Tetap", `Buku Aset Tetap - ${label}`, ["Kode Aset", "Nama Aset", "Kategori", "Tgl Perolehan", "Harga (Rp)", "Residu (Rp)", "Umur (Bln)", "Susut/Bln (Rp)", "Akumulasi (Rp)", "Nilai Buku (Rp)", "Status"], assetRows, [5, 6, 8, 9, 10]);

  // 12. Manajemen_Bukti
  const evRows = snap.evidences.map((e, i) => {
    const r = 6 + i;
    return [e.journal_number, e.receipt_date || "", e.evidence_type, e.merchant_name || "", e.receipt_no || "", e.journal_amount, e.receipt_amount, { formula: `F${r}-G${r}` }, e.verification_status];
  });
  setupTab(wb, "Manajemen_Bukti", `Manajemen Bukti - ${label}`, ["No. Jurnal", "Tanggal", "Jenis Bukti", "Merchant", "No. Struk", "Nominal Jurnal", "Nominal Struk", "Selisih", "Status Audit"], evRows, [6, 7, 8]);

  // 13. Helper_SPT_Tahunan
  const sptRows = snap.sptSummary.map((s) => [s.month_no, MONTH_NAMES[s.month_no - 1] || "", s.gross_revenue, s.cumulative_gross_revenue, s.taxable_revenue, s.tax_rate_pct, s.estimated_pph_final, s.payment_status, s.ntpn_code]);
  setupTab(wb, "Helper_SPT_Tahunan", `Helper SPT Tahunan PP 55 - ${label}`, ["Bulan Ke", "Masa Pajak", "Omzet Bruto (Rp)", "Kumulatif (Rp)", "DPP PPh Final (Rp)", "Tarif (%)", "Estimasi PPh (Rp)", "Status Setor", "Catatan NTPN"], sptRows, [3, 4, 5, 7]);

  // 14. Neraca_Saldo
  const tbRows: any[][] = snap.trialBalance.map((t) => [t.account_code, t.account_name, t.account_type, t.opening_balance, t.period_debit, t.period_credit, t.ending_balance]);
  if (tbRows.length > 0) {
    const endTb = 5 + tbRows.length;
    tbRows.push(["", "TOTAL NERACA SALDO", "", { formula: `SUM(D6:D${endTb})` }, { formula: `SUM(E6:E${endTb})` }, { formula: `SUM(F6:F${endTb})` }, ""]);
  }
  setupTab(wb, "Neraca_Saldo", `Neraca Saldo - ${label}`, ["Kode", "Nama Akun", "Kelompok", "Saldo Awal (Rp)", "Mutasi Debit (Rp)", "Mutasi Kredit (Rp)", "Saldo Akhir (Rp)"], tbRows, [4, 5, 6, 7]);

  // 15. Data_Jurnal
  const juRows: any[][] = snap.journalLines.map((l) => [l.journal_number, l.tx_date, l.account_code, l.account_name, l.description, l.memo || "", l.debit, l.credit, l.channel, l.source, l.kind]);
  if (juRows.length > 0) {
    const endJ = 5 + juRows.length;
    juRows.push(["", "", "", "", "TOTAL JURNAL", "", { formula: `SUM(G6:G${endJ})` }, { formula: `SUM(H6:H${endJ})` }, "", "", ""]);
  }
  setupTab(wb, "Data_Jurnal", `Data Jurnal Umum - ${label}`, ["No. Jurnal", "Tanggal", "Kode Akun", "Nama Akun", "Uraian", "Memo", "Debit (Rp)", "Kredit (Rp)", "Kanal", "Sumber", "Jenis"], juRows, [7, 8]);

  const outBuf = await wb.xlsx.writeBuffer();
  return new Uint8Array(outBuf as ArrayBuffer);
}
