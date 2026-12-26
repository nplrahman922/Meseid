import { describe, expect, it } from "bun:test";
import { validateFinanceMcpCall } from "../../../src/modules/finance/mcp/finance-mcp.validator";
import {
  mergeQueryReportBatchCalls,
  resolveRequestedReportSections,
} from "../../../src/modules/finance/mcp/finance-report-sections.helper";
import { formatDetailedFinanceReportReply } from "../../../src/modules/finance/mcp/finance-report-formatter.helper";

function createMockReportTx() {
  const tx: any = async (strings: TemplateStringsArray) => {
    const q = strings.join(" ");
    if (q.includes("fn_income_statement")) {
      return [
        { account_code: "4101", account_name: "Pendapatan Usaha", account_type: "revenue", amount: 500000 },
        { account_code: "6102", account_name: "Beban Operasional", account_type: "expense", amount: 20000 },
      ];
    }
    if (q.includes("fn_balance_sheet")) {
      return [
        { account_code: "1101", account_name: "Kas Utama", account_type: "asset", amount: 500000 },
        { account_code: "1102", account_name: "Bank Utama", account_type: "asset", amount: 25000000 },
        { account_code: "1103", account_name: "Piutang Usaha", account_type: "asset", amount: 0 },
        { account_code: "2101", account_name: "Utang Usaha", account_type: "liability", amount: 500000 },
        { account_code: "3101", account_name: "Modal Pemilik", account_type: "equity", amount: 32500000 },
      ];
    }
    if (q.includes("fn_trial_balance")) return [];
    if (q.includes("fn_financial_ratios")) {
      return [{ debt_to_equity_ratio: 0.02, net_profit_margin_pct: 96, der_health_status: "Sehat" }];
    }
    if (q.includes("fn_fixed_assets_schedule")) {
      return [
        { asset_code: "AST-001", asset_name: "Laptop Asus", acquisition_cost: 1000000, book_value: 1000000, useful_life_months: 72 },
      ];
    }
    if (q.includes("FROM buku_pembantu")) {
      return [
        { party_name: "Mas Andi", status: "open", outstanding_amount: 500000, due_date: null },
      ];
    }
    if (q.includes("COUNT(*)::int AS cnt")) return [{ cnt: 2 }];
    if (q.includes("FROM jurnal_umum")) {
      return [
        { journal_number: "JU-202611-0027", tx_date: "2026-11-20", description: "Pembelian nasi goreng", total_amount: 20000 },
      ];
    }
    return [];
  };
  return tx;
}

describe("Finance Query Report Selective Sections", () => {
  it("1. Validator menerima parameter sections valid dan menolak bagian tak dikenal", () => {
    const valid = validateFinanceMcpCall({
      tool: "finance_query_report",
      args: { reportType: "laba_rugi", sections: ["net_profit", "debt_receivables", "assets"] },
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.call.args.sections).toEqual(["net_profit", "debt_receivables", "assets"]);
    }

    const invalid = validateFinanceMcpCall({
      tool: "finance_query_report",
      args: { reportType: "laba_rugi", sections: ["unknown_part"] },
    });
    expect(invalid.ok).toBe(false);
  });

  it("2. resolveRequestedReportSections & mergeQueryReportBatchCalls menggabungkan multi-call selektif", () => {
    expect(resolveRequestedReportSections({ reportType: "laba_rugi" })).toEqual({
      sections: ["net_profit"],
      isExplicitFull: false,
    });
    expect(resolveRequestedReportSections({ reportType: "aset" }).isExplicitFull).toBe(true);
    expect(resolveRequestedReportSections({ reportType: "aset", sections: ["assets"] })).toEqual({
      sections: ["assets"],
      isExplicitFull: false,
    });

    const merged = mergeQueryReportBatchCalls([
      { tool: "finance_query_report", args: { reportType: "laba_rugi", sections: ["net_profit"], from: "2026-11-01" } },
      { tool: "finance_query_report", args: { reportType: "neraca", sections: ["debt_receivables"] } },
      { tool: "finance_query_report", args: { reportType: "aset", sections: ["assets"], to: "2026-11-21" } },
    ]);
    expect(merged?.args.sections).toEqual(["net_profit", "debt_receivables", "assets"]);
    expect(merged?.args.from).toBe("2026-11-01");
    expect(merged?.args.to).toBe("2026-11-21");
  });

  it("3. Formatter merender HANYA untung bersih bila diminta net_profit saja", async () => {
    const tx = createMockReportTx();
    const out = await formatDetailedFinanceReportReply(tx, "owner-1", {
      reportType: "laba_rugi",
      sections: ["net_profit"],
      from: "2026-11-01",
      to: "2026-11-21",
    });
    expect(out.replyText).toContain("Laba / Untung Bersih");
    expect(out.replyText).toContain("Rp 480.000");
    expect(out.replyText).not.toContain("Aset Tetap Aktif");
    expect(out.replyText).not.toContain("Kas Tunai");
    expect(out.replyText).not.toContain("Modal Pemilik");
    expect(out.replyText).not.toContain("Transaksi Jurnal Aktif");
  });

  it("4. Formatter merender HANYA 3 bagian terpilih (untung bersih, utang, aset) saat diminta 3 bagian", async () => {
    const tx = createMockReportTx();
    const out = await formatDetailedFinanceReportReply(tx, "owner-1", {
      reportType: "laba_rugi",
      sections: ["net_profit", "debt_receivables", "assets"],
      from: "2026-11-01",
      to: "2026-11-21",
    });
    expect(out.replyText).toContain("Ringkasan Keuangan Terpilih");
    expect(out.replyText).toContain("Laba Bersih");
    expect(out.replyText).toContain("Mas Andi");
    expect(out.replyText).toContain("AST-001");
    expect(out.replyText).not.toContain("Kas Tunai (1101)");
    expect(out.replyText).not.toContain("Modal Pemilik (3101)");
    expect(out.replyText).not.toContain("Transaksi Jurnal Aktif");
  });

  it("5. Formatter tetap merender ringkasan lengkap saat sections: ['full'] atau reportType: 'aset' legacy", async () => {
    const tx = createMockReportTx();
    const full = await formatDetailedFinanceReportReply(tx, "owner-1", {
      reportType: "neraca",
      sections: ["full"],
      from: "2026-11-01",
      to: "2026-11-21",
    });
    expect(full.replyText).toContain("Aset Tetap Aktif");
    expect(full.replyText).toContain("Kas Tunai (1101)");
    expect(full.replyText).toContain("Modal Pemilik (3101)");
    expect(full.replyText).toContain("Laba Rugi");
    expect(full.replyText).toContain("Transaksi Jurnal Aktif");
  });
});
