import type { NamedRangeInput, ProtectedRangeInput, SheetTabInitSpec } from "../../../adapters/google-workspace";

export type TemplateSlot = "01" | "02" | "03" | "04";

export interface TabColumnSpec {
  key: string;
  header: string;
  required: boolean;
  isFormula: boolean;
}

export interface FinanceTabBlueprint {
  slot: TemplateSlot;
  sheetId: number;
  title: string;
  description: string;
  readOnlyTab: boolean;
  columns: TabColumnSpec[];
  namedRanges?: NamedRangeInput[];
}

export interface TemplateWorkbookBlueprint {
  slot: TemplateSlot;
  folderName: string;
  fileTitlePrefix: string;
  tabs: FinanceTabBlueprint[];
}

export function toSheetInitSpec(
  tab: FinanceTabBlueprint,
  businessName: string,
  fiscalYear: number
): SheetTabInitSpec {
  const headerRowValues = tab.columns.map((c) => c.header);
  const protectedRanges: ProtectedRangeInput[] = [
    {
      sheetId: tab.sheetId,
      startRowIndex: 0,
      endRowIndex: 5,
      startColumnIndex: 0,
      endColumnIndex: Math.max(headerRowValues.length, 15),
      description: `Meseid Header Terlindungi (${tab.title})`,
      warningOnly: true,
    },
  ];

  if (tab.readOnlyTab) {
    protectedRanges.push({
      sheetId: tab.sheetId,
      startRowIndex: 5,
      startColumnIndex: 0,
      endColumnIndex: Math.max(headerRowValues.length, 15),
      description: `Meseid Tab Laporan Read-Only (${tab.title})`,
      warningOnly: true,
    });
  } else {
    tab.columns.forEach((col, idx) => {
      if (col.isFormula) {
        protectedRanges.push({
          sheetId: tab.sheetId,
          startRowIndex: 5,
          startColumnIndex: idx,
          endColumnIndex: idx + 1,
          description: `Meseid Kolom Rumus Otomatis (${col.header})`,
          warningOnly: true,
        });
      }
    });
  }

  return {
    sheetId: tab.sheetId,
    title: tab.title,
    bannerTitle: `${businessName.toUpperCase()} — ${tab.title.replace(/_/g, " ").toUpperCase()}`,
    bannerSubtitle: `${tab.description} | Tahun Buku ${fiscalYear} (Disajikan dalam Rupiah)`,
    headerRowValues,
    frozenRows: 5,
    protectedRanges,
    namedRanges: tab.namedRanges,
  };
}
