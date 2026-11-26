import type { Tx } from "../../../db/client";
import { getFinanceReportsAction } from "../actions/get-finance-reports.action";
import { listAssetsAction } from "../actions/list-assets.action";
import { listSubledgerAction } from "../actions/list-subledger.action";
import type { FinanceReportSection } from "./finance-mcp.types";
import {
  resolveRequestedReportSections,
  type ConcreteFinanceReportSection,
} from "./finance-report-sections.helper";

const fmtRp = (n: number) => `Rp ${new Intl.NumberFormat("id-ID").format(Math.round(Number(n || 0)))}`;

const SINGLE_SECTION_TITLES: Record<ConcreteFinanceReportSection, string> = {
  net_profit: "💹 *Laba / Untung Bersih",
  cash_bank: "💵 *Saldo Kas & Bank",
  debt_receivables: "📒 *Utang & Piutang Usaha",
  assets: "💻 *Rincian Aset Tetap",
  equity_capital: "🏛️ *Modal & Ekuitas Pemilik",
  journals: "🧾 *Daftar Transaksi Jurnal Aktif",
  ratios: "📐 *Rasio Kesehatan Keuangan (DER & Margin)",
};

function appendAssetsBlock(lines: string[], assets: any[], includeBalanceTotalAssets?: number): void {
  if (assets.length > 0) {
    const totalBook = assets.reduce((s: number, a: any) => s + Number(a.book_value || 0), 0);
    lines.push(`*Aset Tetap Aktif (${assets.length} unit — Total Nilai Buku: ${fmtRp(totalBook)}):*`);
    for (const a of assets) {
      lines.push(
        `• [${a.asset_code}] *${a.asset_name}* — Perolehan ${fmtRp(a.acquisition_cost)} | Nilai Buku ${fmtRp(a.book_value)} (umur ${a.useful_life_months} bln)`
      );
    }
  } else {
    lines.push(`*Aset Tetap Aktif:* Belum ada aset tetap tercatat.`);
  }
  if (includeBalanceTotalAssets !== undefined) {
    lines.push(`• Total Seluruh Aset (Kas + Bank + Aset Tetap + Piutang): *${fmtRp(includeBalanceTotalAssets)}*`);
  }
}

function appendDebtReceivablesBlock(lines: string[], utangAmt: number, piutangAmt: number, subs: any[], asListTitle: boolean): void {
  const openSubs = subs.filter((s: any) => s.status !== "paid" && s.status !== "voided");
  const subDetail = openSubs
    .map((s: any) => `${s.party_name} (${fmtRp(s.outstanding_amount)}${s.due_date ? `, jatuh tempo ${s.due_date}` : ""})`)
    .join(", ");
  if (asListTitle) lines.push(`*Utang & Piutang:*`);
  lines.push(
    openSubs.length > 0
      ? `• Utang/Piutang Berjalan — Utang: *${fmtRp(utangAmt)}*, Piutang: *${fmtRp(piutangAmt)}* (${subDetail})`
      : `• Utang Usaha (2101): *${fmtRp(utangAmt)}* | Piutang (1103): *${fmtRp(piutangAmt)}*`
  );
}

/**
 * Menyusun laporan keuangan Chat (selektif sesuai `sections` yang diminta Owner, atau ringkasan penuh).
 */
export async function formatDetailedFinanceReportReply(
  tx: Tx,
  ownerId: string,
  args: { reportType?: string; sections?: FinanceReportSection[]; from?: string; to?: string }
): Promise<{ reportData: any; replyText: string }> {
  const { sections, isExplicitFull } = resolveRequestedReportSections(args);
  const need = new Set<ConcreteFinanceReportSection>(sections);

  const rep = await getFinanceReportsAction(tx, ownerId, { from: args.from, to: args.to, type: "all" });
  const toDate = rep.period.to;
  const yearStart = `${toDate.slice(0, 4)}-01-01`;

  const [assetsRes, subsRes, activeJournals, cancelledRows, ytdIncRows] = await Promise.all([
    need.has("assets") ? listAssetsAction(tx, ownerId, { status: "active", asOf: toDate }) : Promise.resolve({ items: [] as any[] }),
    need.has("debt_receivables") ? listSubledgerAction(tx, ownerId, {}) : Promise.resolve({ items: [] as any[] }),
    need.has("journals")
      ? tx<{ journal_number: string; tx_date: string; description: string; total_amount: number }[]>`
          SELECT ju.journal_number, to_char(ju.tx_date, 'YYYY-MM-DD') AS tx_date, ju.description,
                 COALESCE((SELECT SUM(jb.debit) FROM jurnal_baris jb WHERE jb.journal_id = ju.id), 0)::float8 AS total_amount
          FROM jurnal_umum ju
          WHERE ju.owner_id = ${ownerId}::uuid
            AND ju.kind = 'normal'
            AND NOT EXISTS (SELECT 1 FROM jurnal_umum rev WHERE rev.reverses_journal_id = ju.id)
          ORDER BY ju.tx_date DESC, ju.created_at DESC
          LIMIT 12;
        `
      : Promise.resolve([]),
    need.has("journals")
      ? tx<{ cnt: number }[]>`
          SELECT COUNT(*)::int AS cnt FROM jurnal_umum ju
          WHERE ju.owner_id = ${ownerId}::uuid AND ju.kind = 'normal'
            AND EXISTS (SELECT 1 FROM jurnal_umum rev WHERE rev.reverses_journal_id = ju.id);
        `
      : Promise.resolve([{ cnt: 0 }]),
    need.has("net_profit")
      ? tx<{ account_type: string; amount: number }[]>`
          SELECT account_type, amount::float8 AS amount
          FROM fn_income_statement(${ownerId}::uuid, ${yearStart}::date, ${toDate}::date);
        `
      : Promise.resolve([]),
  ]);

  const bsItems: any[] = rep.balanceSheet?.items || [];
  const accLine = (code: string) => bsItems.find((i) => i.account_code === code);
  const kasAmt = Number(accLine("1101")?.amount || 0);
  const bankAmt = Number(accLine("1102")?.amount || 0);
  const modalAmt = Number(accLine("3101")?.amount || 0);
  const utangAmt = Number(accLine("2101")?.amount || 0);
  const piutangAmt = Number(accLine("1103")?.amount || 0);

  const lines: string[] = [];
  if (isExplicitFull) {
    lines.push(
      args.reportType === "aset" && !args.sections?.length
        ? `💻 *Rincian Aset & Posisi Keuangan (per ${toDate})*`
        : `📊 *Ringkasan Pembukuan & Posisi Keuangan (per ${toDate})*`
    );
  } else if (sections.length === 1) {
    lines.push(`${SINGLE_SECTION_TITLES[sections[0]!]} (per ${toDate})*`);
  } else {
    lines.push(`📊 *Ringkasan Keuangan Terpilih (per ${toDate})*`);
  }

  if (isExplicitFull) {
    lines.push("");
    appendAssetsBlock(lines, assetsRes.items);
    lines.push("");
    lines.push(`*Posisi Neraca (${rep.balanceSheet?.isBalanced ? "Seimbang" : "Selisih"}):*`);
    lines.push(`• Kas Tunai (1101): *${fmtRp(kasAmt)}*`);
    lines.push(`• Rekening Bank (1102): *${fmtRp(bankAmt)}*`);
    lines.push(`• Total Aset (Kas + Bank + Aset Tetap + Piutang): *${fmtRp(rep.balanceSheet?.totalAssets || 0)}*`);
    lines.push(`• Modal Pemilik (3101): *${fmtRp(modalAmt)}*`);
    appendDebtReceivablesBlock(lines, utangAmt, piutangAmt, subsRes.items || [], false);
  } else {
    for (const sec of sections) {
      lines.push("");
      if (sec === "assets") {
        appendAssetsBlock(lines, assetsRes.items, Number(rep.balanceSheet?.totalAssets || 0));
      } else if (sec === "cash_bank") {
        lines.push(`*Kas & Bank:*`);
        lines.push(`• Kas Tunai (1101): *${fmtRp(kasAmt)}*`);
        lines.push(`• Rekening Bank (1102): *${fmtRp(bankAmt)}*`);
        lines.push(`• Total Kas & Bank: *${fmtRp(kasAmt + bankAmt)}*`);
      } else if (sec === "equity_capital") {
        lines.push(`*Modal Pemilik:*`);
        lines.push(`• Modal Pemilik (3101): *${fmtRp(modalAmt)}*`);
      } else if (sec === "debt_receivables") {
        appendDebtReceivablesBlock(lines, utangAmt, piutangAmt, subsRes.items || [], true);
      } else if (sec === "ratios" && rep.ratios) {
        lines.push(`*Rasio Keuangan:*`);
        lines.push(`• DER (Utang / Modal): *${Number(rep.ratios.debt_to_equity_ratio || 0).toFixed(2)}x* (${rep.ratios.der_health_status || "-"})`);
        lines.push(`• Margin Laba Bersih: *${Number(rep.ratios.net_profit_margin_pct || 0).toFixed(1)}%*`);
      }
    }
  }

  if (need.has("net_profit")) {
    const inc = rep.incomeStatement;
    const ytdRev = ytdIncRows.filter((r) => r.account_type === "revenue").reduce((s, r) => s + Number(r.amount || 0), 0);
    const ytdExp = ytdIncRows.filter((r) => r.account_type === "expense").reduce((s, r) => s + Number(r.amount || 0), 0);
    lines.push("");
    lines.push(`*Laba Rugi:*`);
    lines.push(
      `• Periode ${rep.period.from} s.d. ${rep.period.to}: Pendapatan ${fmtRp(inc.totalRevenue)}, Beban ${fmtRp(inc.totalExpense)}, Laba Bersih *${fmtRp(inc.netProfit)}*`
    );
    if (ytdRev !== inc.totalRevenue || ytdExp !== inc.totalExpense) {
      lines.push(
        `• Kumulatif Tahun ${toDate.slice(0, 4)}: Pendapatan ${fmtRp(ytdRev)}, Beban ${fmtRp(ytdExp)}, Laba Bersih *${fmtRp(ytdRev - ytdExp)}*`
      );
    }
  }

  if (need.has("journals")) {
    const cancelledCount = Number(cancelledRows[0]?.cnt || 0);
    lines.push("");
    if (activeJournals.length > 0) {
      lines.push(`*Transaksi Jurnal Aktif (${activeJournals.length} aktif${cancelledCount > 0 ? `, ${cancelledCount} dibatalkan` : ""}):*`);
      for (const j of activeJournals) {
        lines.push(`• [${j.journal_number}] ${j.tx_date} — ${j.description} (*${fmtRp(j.total_amount)}*)`);
      }
    } else {
      lines.push(`*Transaksi Jurnal Aktif:* 0 aktif${cancelledCount > 0 ? ` (${cancelledCount} dibatalkan)` : ""}.`);
    }
  }

  return { reportData: { ...rep, requestedSections: sections }, replyText: lines.join("\n") };
}
