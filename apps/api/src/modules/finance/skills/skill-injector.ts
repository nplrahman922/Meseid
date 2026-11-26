import { readFileSync } from "node:fs";
import { join } from "node:path";

export type FinanceSkillFile =
  | "skill-01-kas-jurnal.md"
  | "skill-02-utang-piutang-aset.md"
  | "skill-03-laporan-audit.md"
  | "skill-04-spt-ekspor.md"
  | "skill-05-dokumen-umum.md";

const skillCache = new Map<string, string>();

function readSkillFile(name: FinanceSkillFile): string {
  const cached = skillCache.get(name);
  if (cached !== undefined) return cached;
  try {
    const text = readFileSync(join(__dirname, name), "utf-8").trim();
    skillCache.set(name, text);
    return text;
  } catch {
    return "";
  }
}

export interface FinanceSkillDetectionResult {
  shouldInject: boolean;
  isStrongFinanceIntent: boolean;
  selectedSkills: FinanceSkillFile[];
  promptBlock: string;
}

const KW_JOURNAL_CASH =
  /(?:\b(?:catat|beli|jual|bayar|terima|pengeluaran|pemasukan|kas|jurnal|struk|nota|kwitansi|transaksi|pembukuan|tambahin|tamnabin|tambahkan|masukin|modal|ekuitas|prive|setoran|rekening|bank|saldo\s*awal|receipt|expense|income|revenue|record|journal)\b|領収書|レシート|経費|売上|仕訳)/i;
const KW_EDIT_MUTATION =
  /(?:\b(?:edit|ubah|diubah|revisi|koreksi|perbaiki|ganti|diganti|sesuaikan|penyesuaian|nominal|update|modify|change)\b)/i;
const KW_SUBLEDGER_ASSET =
  /(?:\b(?:utang|hutang|piutang|cicil|lunasi|pelunasan|tempo|supplier|aset|penyusutan|depresiasi|payable|receivable|installment|asset|depreciation|debt)\b|買掛|売掛|資産|減価償却)/i;
const KW_REPORT_DELETE =
  /(?:\b(?:laporan|laba|rugi|neraca|omzet|rasio|der|saldo|batal\s*jurnal|hapus\s*transaksi|reversal|report|balance\s*sheet|income\s*statement|profit|loss|audit|reset|bersihkan|kosongkan|hapus\s+semua|batalkan\s+semua|opsi\s+(?:1|2|satu|dua)|pilih\s+(?:opsi\s*)?(?:1|2|satu|dua))\b|\b(?:hapus|batalkan|cancel|reverse|void)\b.*\b(?:transaksi|jurnal|catatan|beli|bayar|pengeluaran|pemasukan|tadi|semua)\b|決算|損益|貸借|レポート)/i;
const KW_TAX_EXPORT =
  /(?:\b(?:pajak|spt|ntpn|pp\s*55|ekspor|export|pdf|excel|xlsx|download|arsip|tax|taxes)\b|確定申告|税金|出力)/i;
const KW_GENERAL_DOCS =
  /(?:\b(?:invoice|faktur|tagihan|penawaran|quotation|kwitansi|kuitansi|dokumen|revert|kembalikan\s*versi|docx|lampiran)\b|請求書|見積書)/i;
const KW_SELECTION_OR_CONFIRM =
  /^(?:ya|yes|iya|oke|ok|setuju|simpan|konfirmasi|batal|cancel|tidak|no|はい|いいえ|nomor\s*\d+|no\.?\s*\d+|\d+)/i;

export function buildFinanceContractReminder(): string {
  return [
    "PANDUAN EKSEKUSI MCP PEMBUKUAN & DOKUMEN (`finance_mcp`):",
    "Jika mengeksekusi operasi pembukuan/edit/hapus/laporan/pajak/ekspor/dokumen, WAJIB gunakan `finance_mcp` (jangan memakai field `transactions`/`transaction` lama; biarkan `transactions: []` dan `transaction: null`).",
    '`"finance_mcp": { "tool": "<nama_tool>", "args": { ... } }`',
    "Daftar tool: `finance_record_transaction`, `finance_search_entries`, `finance_update_entry`, `finance_delete_or_reverse`, `finance_confirm_pending`, `finance_query_report`, `finance_update_tax_ntpn`, `finance_export_period_report`, `doc_list_or_read`, `doc_create_from_template`, `doc_patch_or_revert`.",
    "PENTING: Untuk MENGEDIT transaksi yang sudah ada (misal ganti nominal/keterangan), WAJIB panggil `finance_update_entry` dengan `targetType: \"journal\"` dan `targetId` (atau `query`). JANGAN memanggil `finance_record_transaction` saat mengedit transaksi.",
  ].join("\n");
}

/**
 * Selektor sekunder modul markdown skill (`skill-01..05.md`) agar konteks tetap hemat pada sapaan biasa.
 * Untuk Owner Pro pada mode assistant, daftar tool MCP (`financeTools`) tetap selalu disuntikkan secara AI-first.
 */
export function detectFinanceSkillTopics(params: {
  userMessage: string;
  hasPhotoAttachment?: boolean;
  hasPendingFinanceAction?: boolean;
  hasRecentDocContext?: boolean;
}): FinanceSkillDetectionResult {
  const msg = (params.userMessage || "").trim();
  const selected = new Set<FinanceSkillFile>();

  if (params.hasPhotoAttachment || KW_JOURNAL_CASH.test(msg)) {
    selected.add("skill-01-kas-jurnal.md");
  }
  if (KW_EDIT_MUTATION.test(msg)) {
    selected.add("skill-01-kas-jurnal.md");
    selected.add("skill-02-utang-piutang-aset.md");
    selected.add("skill-03-laporan-audit.md");
  }
  if (KW_SUBLEDGER_ASSET.test(msg)) {
    selected.add("skill-01-kas-jurnal.md");
    selected.add("skill-02-utang-piutang-aset.md");
  }
  if (KW_REPORT_DELETE.test(msg)) {
    selected.add("skill-03-laporan-audit.md");
  }
  if (KW_TAX_EXPORT.test(msg)) {
    selected.add("skill-04-spt-ekspor.md");
  }
  if (KW_GENERAL_DOCS.test(msg) || params.hasRecentDocContext) {
    selected.add("skill-05-dokumen-umum.md");
  }

  const isSelectionWithPending = Boolean(
    params.hasPendingFinanceAction && (KW_SELECTION_OR_CONFIRM.test(msg) || msg.length > 0)
  );
  if (isSelectionWithPending && selected.size === 0) {
    selected.add("skill-01-kas-jurnal.md");
    selected.add("skill-02-utang-piutang-aset.md");
    selected.add("skill-03-laporan-audit.md");
    selected.add("skill-05-dokumen-umum.md");
  }

  const selectedList = Array.from(selected);
  const shouldInject = selectedList.length > 0;
  const isStrongFinanceIntent =
    KW_JOURNAL_CASH.test(msg) ||
    KW_EDIT_MUTATION.test(msg) ||
    KW_SUBLEDGER_ASSET.test(msg) ||
    KW_REPORT_DELETE.test(msg) ||
    KW_TAX_EXPORT.test(msg) ||
    KW_GENERAL_DOCS.test(msg);

  if (!shouldInject) {
    return {
      shouldInject: false,
      isStrongFinanceIntent: false,
      selectedSkills: [],
      promptBlock: "",
    };
  }

  const skillContents = selectedList.map((s) => readSkillFile(s)).filter(Boolean);
  return {
    shouldInject: true,
    isStrongFinanceIntent,
    selectedSkills: selectedList,
    promptBlock: [buildFinanceContractReminder(), ...skillContents].join("\n\n"),
  };
}
