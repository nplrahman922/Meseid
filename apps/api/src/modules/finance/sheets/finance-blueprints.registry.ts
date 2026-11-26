import { TEMPLATE_01_TABS, TEMPLATE_02_TABS } from "./blueprint-01-02.tabs";
import { TEMPLATE_03_TABS, TEMPLATE_04_TABS } from "./blueprint-03-04.tabs";
import type { FinanceTabBlueprint, TemplateSlot, TemplateWorkbookBlueprint } from "./finance-sheets.types";

export const WORKSPACE_ARCHIVE_FOLDER_NAME = "05 - Arsip Ekspor Laporan";

export const FINANCE_WORKBOOK_BLUEPRINTS: TemplateWorkbookBlueprint[] = [
  {
    slot: "01",
    folderName: "01 - Kas & Transaksi Harian",
    fileTitlePrefix: "01 - Kas & Transaksi Harian",
    tabs: TEMPLATE_01_TABS,
  },
  {
    slot: "02",
    folderName: "02 - Utang, Piutang & Aset",
    fileTitlePrefix: "02 - Utang, Piutang & Aset",
    tabs: TEMPLATE_02_TABS,
  },
  {
    slot: "03",
    folderName: "03 - Laporan Keuangan",
    fileTitlePrefix: "03 - Laporan Keuangan",
    tabs: TEMPLATE_03_TABS,
  },
  {
    slot: "04",
    folderName: "04 - Pajak & Helper SPT",
    fileTitlePrefix: "04 - Pajak & Helper SPT",
    tabs: TEMPLATE_04_TABS,
  },
];

export function getWorkbookBlueprintBySlot(slot: TemplateSlot): TemplateWorkbookBlueprint {
  const found = FINANCE_WORKBOOK_BLUEPRINTS.find((b) => b.slot === slot);
  if (!found) {
    throw new Error(`Blueprint template slot '${slot}' tidak ditemukan.`);
  }
  return found;
}

export function getAllTabBlueprints(): FinanceTabBlueprint[] {
  return FINANCE_WORKBOOK_BLUEPRINTS.flatMap((b) => b.tabs);
}

export function findTabBlueprintByName(tabTitle: string): FinanceTabBlueprint | undefined {
  const target = tabTitle.trim().toLowerCase();
  return getAllTabBlueprints().find((t) => t.title.toLowerCase() === target);
}
