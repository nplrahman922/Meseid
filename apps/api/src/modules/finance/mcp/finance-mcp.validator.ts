import type { FinanceMcpToolName, ValidatedFinanceMcpCall } from "./finance-mcp.types";
import { normalizeReportSectionsInput } from "./finance-report-sections.helper";

const ALLOWED_TOOLS = new Set<FinanceMcpToolName>([
  "finance_record_transaction",
  "finance_search_entries",
  "finance_update_entry",
  "finance_delete_or_reverse",
  "finance_confirm_pending",
  "finance_query_report",
  "finance_update_tax_ntpn",
  "finance_export_period_report",
  "doc_list_or_read",
  "doc_create_from_template",
  "doc_patch_or_revert",
]);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isFinitePositive(n: any): n is number {
  return typeof n === "number" && Number.isFinite(n) && n > 0;
}

function normalizeRawInvocation(raw: any): { name: string; args: Record<string, any> } | null {
  if (!raw || typeof raw !== "object") return null;

  // 1. Format Native OpenAI `tool_calls`
  if (raw.function?.name) {
    let parsedArgs = raw.function.arguments;
    if (typeof parsedArgs === "string") {
      try {
        parsedArgs = JSON.parse(parsedArgs);
      } catch {
        return null;
      }
    }
    return {
      name: String(raw.function.name),
      args: typeof parsedArgs === "object" && parsedArgs !== null ? parsedArgs : {},
    };
  }

  // 2. Format Normalized Tool Call (`{ name, arguments }`) atau JSON Fallback (`{ tool, args }`)
  const name = raw.tool || raw.name;
  const rawArgs = raw.args ?? raw.arguments ?? {};
  if (!name) return null;
  const args =
    typeof rawArgs === "string"
      ? (() => {
          try {
            return JSON.parse(rawArgs);
          } catch {
            return null;
          }
        })()
      : rawArgs;

  if (!args || typeof args !== "object") return null;
  return { name: String(name), args };
}

/**
 * Validator Kontrak Lintas Model (TC-MCP-55):
 * Memastikan native `tool_calls` (Pro) maupun JSON Fallback (`finance_mcp`) melewati
 * skema & validasi argumen TypeScript yang persis sama sebelum menyentuh PostgreSQL.
 */
export function validateFinanceMcpCall(
  rawInvocation: any
): { ok: true; call: ValidatedFinanceMcpCall } | { ok: false; error: string } {
  const norm = normalizeRawInvocation(rawInvocation);
  if (!norm) {
    return { ok: false, error: "Struktur pemanggilan tool MCP pembukuan tidak valid." };
  }

  if (!ALLOWED_TOOLS.has(norm.name as FinanceMcpToolName)) {
    return { ok: false, error: `Tool MCP '${norm.name}' tidak dikenal.` };
  }

  const tool = norm.name as FinanceMcpToolName;
  const a = norm.args;

  switch (tool) {
    case "finance_record_transaction": {
      if (Array.isArray(a.items) && a.items.length > 0) {
        for (const item of a.items) {
          if (!item || typeof item !== "object" || typeof item.description !== "string" || !item.description.trim()) {
            return { ok: false, error: "Setiap item dalam daftar transaksi wajib memiliki deskripsi." };
          }
          if (item.txDate !== undefined && item.txDate !== null && !ISO_DATE_RE.test(String(item.txDate))) {
            return { ok: false, error: "Format txDate item wajib YYYY-MM-DD." };
          }
          const itemAmt = Number(item.amount ?? 0);
          if (!isFinitePositive(itemAmt)) {
            return { ok: false, error: `Nominal '${item.description}' harus lebih besar dari 0.` };
          }
          if (item.entryKind === "asset") {
            const res = Number(item.residualValue ?? 0);
            if (res < 0 || res > itemAmt) {
              return { ok: false, error: "Nilai residu aset tidak boleh melebihi harga perolehan." };
            }
          }
        }
        return { ok: true, call: { tool, args: a } };
      }
      if (typeof a.description !== "string" || !a.description.trim()) {
        return { ok: false, error: "Deskripsi transaksi wajib diisi." };
      }
      if (a.txDate !== undefined && a.txDate !== null && !ISO_DATE_RE.test(String(a.txDate))) {
        return { ok: false, error: "Format txDate wajib YYYY-MM-DD." };
      }
      if (a.entryKind !== "settle_subledger") {
        const effectiveAmount = Number(a.amount ?? a.ocrReceipt?.receiptAmount ?? 0);
        if (!isFinitePositive(effectiveAmount)) {
          return { ok: false, error: "Nominal transaksi belum terbaca atau harus lebih besar dari 0." };
        }
      }
      if (a.entryKind === "asset") {
        const cost = Number(a.amount ?? a.acquisitionCost ?? 0);
        const res = Number(a.residualValue ?? 0);
        if (!isFinitePositive(cost) || res < 0 || res > cost) {
          return { ok: false, error: "Nilai residu aset tidak boleh melebihi harga perolehan." };
        }
      }
      return { ok: true, call: { tool, args: a } };
    }

    case "finance_search_entries": {
      const validTargets = ["journal", "subledger", "asset"];
      if (a.targetType && !validTargets.includes(String(a.targetType))) {
        return { ok: false, error: "targetType pencarian tidak valid." };
      }
      return { ok: true, call: { tool, args: a } };
    }

    case "finance_update_entry": {
      const normalizedTarget = ["journal", "subledger", "asset", "evidence"].includes(String(a.targetType))
        ? String(a.targetType)
        : !a.targetType || ["transaction", "expense", "income", "kas", "jurnal"].includes(String(a.targetType).toLowerCase())
          ? "journal"
          : String(a.targetType);
      const validTargets = ["journal", "subledger", "asset", "evidence"];
      if (!validTargets.includes(normalizedTarget)) {
        return { ok: false, error: "targetType update tidak valid." };
      }
      a.targetType = normalizedTarget;
      if (a.targetId === undefined && (a.journalId || a.id)) {
        a.targetId = a.journalId || a.id;
      }
      if (a.newAmount === undefined && (a.amount !== undefined || a.nominal !== undefined)) {
        a.newAmount = Number(a.amount ?? a.nominal);
      }
      if (a.description === undefined && a.notes) {
        a.description = a.notes;
      }
      if (a.dueDate && !ISO_DATE_RE.test(String(a.dueDate))) {
        return { ok: false, error: "Format dueDate wajib YYYY-MM-DD." };
      }
      return { ok: true, call: { tool, args: a } };
    }

    case "finance_delete_or_reverse": {
      if (!a.journalId && !a.query && a.targetId) {
        a.journalId = a.targetId;
      }
      if (!a.journalId && !a.query && a.description) {
        a.query = a.description;
      }
      const isResetAll =
        a.resetAll === true ||
        /^(?:all|semua|reset|reset_all)$/i.test(String(a.query || "").trim());
      if (isResetAll) {
        a.resetAll = true;
      }
      if (!a.resetAll && !a.journalId && !a.query) {
        return { ok: false, error: "Wajib menyertakan journalId, query pencarian transaksi, atau resetAll: true." };
      }
      return { ok: true, call: { tool, args: a } };
    }

    case "finance_confirm_pending": {
      const dec = String(a.decision || "").toLowerCase();
      if (!["confirm", "cancel"].includes(dec)) {
        return { ok: false, error: "decision konfirmasi wajib 'confirm' atau 'cancel'." };
      }
      a.decision = dec;
      return { ok: true, call: { tool, args: a } };
    }

    case "finance_query_report": {
      const validReports = ["laba_rugi", "neraca", "neraca_saldo", "rasio_der", "kas", "spt_annual", "aset"];
      if (!validReports.includes(String(a.reportType))) {
        return { ok: false, error: `Jenis laporan '${a.reportType}' tidak didukung.` };
      }
      if (a.sections !== undefined && a.sections !== null) {
        const secNorm = normalizeReportSectionsInput(a.sections);
        if (!secNorm.ok) {
          return { ok: false, error: secNorm.error };
        }
        a.sections = secNorm.sections;
      }
      return { ok: true, call: { tool, args: a } };
    }

    case "finance_update_tax_ntpn": {
      const year = Number(a.taxYear);
      const month = Number(a.monthNo);
      if (!Number.isInteger(year) || year < 2020 || year > 2100) {
        return { ok: false, error: "taxYear tidak valid (2020..2100)." };
      }
      if (!Number.isInteger(month) || month < 1 || month > 12) {
        return { ok: false, error: "monthNo tidak valid (1..12)." };
      }
      if (!["unpaid", "paid", "exempt_under_500m"].includes(String(a.paymentStatus))) {
        return { ok: false, error: "paymentStatus pajak tidak valid." };
      }
      if (a.paymentStatus === "paid" && !String(a.ntpnCode || "").trim()) {
        return { ok: false, error: "Nomor NTPN wajib diisi saat status setor = paid." };
      }
      return { ok: true, call: { tool, args: a } };
    }

    case "finance_export_period_report": {
      if (!ISO_DATE_RE.test(String(a.periodStart)) || !ISO_DATE_RE.test(String(a.periodEnd))) {
        return { ok: false, error: "Format periodStart dan periodEnd wajib YYYY-MM-DD." };
      }
      if (String(a.periodEnd) < String(a.periodStart)) {
        return { ok: false, error: "periodEnd tidak boleh lebih awal dari periodStart." };
      }
      if (!["pdf", "xlsx"].includes(String(a.format))) {
        return { ok: false, error: "Format ekspor wajib 'pdf' atau 'xlsx'." };
      }
      return { ok: true, call: { tool, args: a } };
    }

    case "doc_list_or_read": {
      return { ok: true, call: { tool, args: a } };
    }

    case "doc_create_from_template": {
      if (!["invoice", "quotation", "receipt"].includes(String(a.templateKey))) {
        return { ok: false, error: "templateKey wajib salah satu dari invoice, quotation, receipt." };
      }
      if (!a.fields || typeof a.fields !== "object") {
        return { ok: false, error: "Objek fields dokumen wajib diisi." };
      }
      if (a.outputFormat && !["pdf", "docx"].includes(String(a.outputFormat))) {
        return { ok: false, error: "outputFormat wajib 'pdf' atau 'docx'." };
      }
      return { ok: true, call: { tool, args: a } };
    }

    case "doc_patch_or_revert": {
      if (!String(a.documentId || "").trim()) {
        return { ok: false, error: "documentId wajib diisi untuk patch/revert dokumen." };
      }
      const mode = a.mode || (a.targetVersionNo ? "revert" : "patch");
      if (mode === "revert") {
        const v = Number(a.targetVersionNo);
        if (!Number.isInteger(v) || v < 1) {
          return { ok: false, error: "targetVersionNo wajib bilangan bulat >= 1." };
        }
      } else if (!a.fields || typeof a.fields !== "object") {
        return { ok: false, error: "Objek fields perubahan wajib diisi." };
      }
      return { ok: true, call: { tool, args: a } };
    }
  }
}
