import type { ExportFinanceDocumentInput, ReportGranularity } from "../dokumen.types";
import type { FinanceExportSnapshot } from "./finance-export-data.loader";
import { renderAnnualFinancePdf } from "./finance-pdf-annual.renderer";
import { renderDailyFinancePdf } from "./finance-pdf-daily.renderer";
import { renderMonthlyFinancePdf } from "./finance-pdf-monthly.renderer";
import { renderWeeklyFinancePdf } from "./finance-pdf-weekly.renderer";

/**
 * Menentukan granularitas laporan PDF secara otomatis berdasarkan panjang rentang tanggal `A..B`
 * apabila pemanggil memilih `'auto'` (Daily <= 1 hari, Weekly <= 7 hari, Monthly <= 35 hari, Annual > 35 hari).
 */
export function resolveReportGranularity(
  periodStart: string,
  periodEnd: string,
  requested?: "auto" | ReportGranularity
): ReportGranularity {
  if (requested && requested !== "auto") {
    return requested;
  }
  const s = new Date(`${periodStart}T00:00:00Z`).getTime();
  const e = new Date(`${periodEnd}T00:00:00Z`).getTime();
  const days = Math.max(1, Math.round((e - s) / 86400000) + 1);
  if (days <= 1) return "daily";
  if (days <= 7) return "weekly";
  if (days <= 35) return "monthly";
  return "annual";
}

export async function renderFinancePdfReport(
  snap: FinanceExportSnapshot,
  opts: ExportFinanceDocumentInput
): Promise<{ bytes: Uint8Array; granularity: ReportGranularity }> {
  const granularity = resolveReportGranularity(
    opts.periodStart,
    opts.periodEnd,
    opts.granularity
  );

  let bytes: Uint8Array;
  switch (granularity) {
    case "daily":
      bytes = await renderDailyFinancePdf(snap, opts);
      break;
    case "weekly":
      bytes = await renderWeeklyFinancePdf(snap, opts);
      break;
    case "annual":
      bytes = await renderAnnualFinancePdf(snap, opts);
      break;
    case "monthly":
    default:
      bytes = await renderMonthlyFinancePdf(snap, opts);
      break;
  }

  return { bytes, granularity };
}
