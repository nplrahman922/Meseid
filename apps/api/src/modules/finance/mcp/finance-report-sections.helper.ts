import type { FinanceReportSection } from "./finance-mcp.types";

export const VALID_FINANCE_REPORT_SECTIONS: readonly FinanceReportSection[] = [
  "net_profit",
  "cash_bank",
  "debt_receivables",
  "assets",
  "equity_capital",
  "journals",
  "ratios",
  "full",
];

const VALID_SECTION_SET = new Set<string>(VALID_FINANCE_REPORT_SECTIONS);

export type ConcreteFinanceReportSection = Exclude<FinanceReportSection, "full">;

const FULL_SUMMARY_SECTIONS: ConcreteFinanceReportSection[] = [
  "assets",
  "cash_bank",
  "equity_capital",
  "debt_receivables",
  "net_profit",
  "journals",
];

export function normalizeReportSectionsInput(raw: unknown): {
  ok: true;
  sections?: FinanceReportSection[];
} | {
  ok: false;
  error: string;
} {
  if (raw === undefined || raw === null) {
    return { ok: true, sections: undefined };
  }
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
    ? raw.split(",").map((s) => s.trim()).filter(Boolean)
    : null;
  if (!list) {
    return { ok: false, error: "Parameter sections laporan harus berupa array teks bagian laporan." };
  }
  if (list.length === 0) {
    return { ok: true, sections: undefined };
  }
  const normalized: FinanceReportSection[] = [];
  for (const item of list) {
    const val = String(item || "").trim();
    if (!VALID_SECTION_SET.has(val)) {
      return {
        ok: false,
        error: `Bagian laporan '${val}' tidak dikenal. Gunakan: ${VALID_FINANCE_REPORT_SECTIONS.join(", ")}.`,
      };
    }
    if (!normalized.includes(val as FinanceReportSection)) {
      normalized.push(val as FinanceReportSection);
    }
  }
  return { ok: true, sections: normalized };
}

/**
 * Memetakan `sections` eksplisit (prioritas utama) atau `reportType` tunggal
 * menjadi daftar bagian laporan konkret yang perlu dihitung & ditampilkan.
 */
export function resolveRequestedReportSections(args: {
  reportType?: string;
  sections?: FinanceReportSection[];
}): { sections: ConcreteFinanceReportSection[]; isExplicitFull: boolean } {
  if (Array.isArray(args.sections) && args.sections.length > 0) {
    if (args.sections.includes("full")) {
      return { sections: [...FULL_SUMMARY_SECTIONS], isExplicitFull: true };
    }
    const concrete = args.sections.filter((s): s is ConcreteFinanceReportSection => s !== "full");
    return { sections: concrete, isExplicitFull: false };
  }

  switch (args.reportType) {
    case "kas":
      return { sections: ["cash_bank"], isExplicitFull: false };
    case "laba_rugi":
      return { sections: ["net_profit"], isExplicitFull: false };
    case "rasio_der":
      return { sections: ["ratios"], isExplicitFull: false };
    case "neraca":
      return {
        sections: ["cash_bank", "assets", "debt_receivables", "equity_capital"],
        isExplicitFull: false,
      };
    case "aset":
    case "neraca_saldo":
    default:
      // Pertahankan ringkasan lengkap saat caller lama memanggil `aset` tanpa parameter `sections`
      return { sections: [...FULL_SUMMARY_SECTIONS], isExplicitFull: true };
  }
}

/**
 * Menggabungkan beberapa pemanggilan `finance_query_report` paralel dari AI
 * (mis. bertanya untung bersih + utang + aset sekaligus) menjadi satu query terpadu.
 */
export function mergeQueryReportBatchCalls(
  calls: Array<{ tool: string; args: Record<string, any> }>
): { tool: "finance_query_report"; args: Record<string, any> } | null {
  const queryCalls = calls.filter(
    (c) => c.tool === "finance_query_report" && c.args?.reportType !== "spt_annual"
  );
  if (queryCalls.length <= 1) return null;

  const mergedSections: FinanceReportSection[] = [];
  let minFrom: string | undefined;
  let maxTo: string | undefined;

  for (const call of queryCalls) {
    const resolved = resolveRequestedReportSections(call.args);
    for (const sec of resolved.sections) {
      if (!mergedSections.includes(sec)) {
        mergedSections.push(sec);
      }
    }
    const f = typeof call.args?.from === "string" ? call.args.from.trim() : "";
    const t = typeof call.args?.to === "string" ? call.args.to.trim() : "";
    if (f && (!minFrom || f < minFrom)) minFrom = f;
    if (t && (!maxTo || t > maxTo)) maxTo = t;
  }

  return {
    tool: "finance_query_report",
    args: {
      reportType: queryCalls[0]?.args?.reportType || "laba_rugi",
      sections: mergedSections,
      ...(minFrom ? { from: minFrom } : {}),
      ...(maxTo ? { to: maxTo } : {}),
    },
  };
}
