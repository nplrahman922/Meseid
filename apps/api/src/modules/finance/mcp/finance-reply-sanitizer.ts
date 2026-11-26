const CELL_COORD_HALLUCINATION_RE =
  /(?:\b(?:sel|cell|kolom|column|baris|row)\s+[A-Z]{1,3}\d{1,5}\b|'(?:Buku_Kas|Data_Jurnal|Manajemen_Bukti|Buku_Utang|Buku_Piutang|Utang_Piutang|Buku_Aset_Tetap|Helper_SPT_Tahunan|Neraca_Saldo|Buku_Besar)'![A-Z]{1,3}\d{1,5})/i;

const FAKE_PENDING_CONFIRM_HALLUCINATION_RE =
  /(?:Konfirmasi\s+(?:Perubahan|Pencatatan|Edit|Pembatalan)\s+Transaksi|Ketik\s+\*?Ya\*?\s+untuk\s+(?:menyimpan|memperbarui|membatalkan))/i;

const FAKE_MUTATION_CLAIM_RE =
  /(?:telah\s+resmi\s+(?:dibatalkan|direset|dihapus|tercatat|disimpan|diperbarui)|berhasil\s+(?:dibatalkan|direset|dihapus|disesuaikan|disimpan)\s+(?:menggunakan|dengan|ke)\s+(?:jurnal\s+pembalik|pembukuan)|catatan\s+transaksi\s+sudah\s+kembali\s+bersih|pembukuan\s+kas\s+hari\s+ini\s+sudah\s+resmi\s+diperbarui|(?:transaksi|pembukuan|jurnal|pemasukan|pengeluaran|kas)\b[^.\n]{0,80}\b(?:berhasil|sudah|telah)\s+(?:di(?:catat|simpan|masukkan|perbarui|hapus|batalkan)|tercatat|tersimpan)\b|(?:berhasil|sudah|telah)\s+(?:di(?:catat|simpan|masukkan)|tercatat|tersimpan)\s+(?:ke|di|dalam)\s+(?:pembukuan|jurnal|kas|database|sistem))/i;

/**
 * Penjaga anti-halusinasi pembukuan (`TC-MCP-57`):
 * - Melarang klaim ubah sel mentah (`G9` / `'Buku_Kas'!F8`).
 * - Melarang draf konfirmasi palsu maupun klaim sukses simpan/reset/edit bila backend tidak mengeksekusi tool.
 */
export function sanitizeFinanceHallucinationReply(params: {
  replyText: string;
  executedByBackend: boolean;
  responseLanguage?: string;
  persona?: "assistant" | "admin";
  isVerifiedOwner?: boolean;
  blockFakeSaveClaims?: boolean;
}): { sanitized: boolean; replyText: string } {
  const text = (params.replyText || "").trim();
  if (!text) return { sanitized: false, replyText: text };

  const isEn = (params.responseLanguage || "").toLowerCase().startsWith("en");
  const isOwnerAssistant = params.persona !== "admin";

  if (!params.executedByBackend && CELL_COORD_HALLUCINATION_RE.test(text)) {
    return {
      sanitized: true,
      replyText: isEn
        ? "Please note: I cannot modify spreadsheet cells directly by coordinate. If you want to record or update a financial transaction, please state the transaction description, amount, and date clearly so I can process it safely via the bookkeeping system."
        : "Mohon maaf, saya belum mencatat perubahan apa pun karena sistem hanya memperbarui pembukuan melalui perintah transaksi tervalidasi (bukan langsung ke sel spreadsheet). Silakan sebutkan keterangan transaksi, tanggal, dan nominal agar saya proses dengan aman ya.",
    };
  }

  if (!params.executedByBackend && FAKE_PENDING_CONFIRM_HALLUCINATION_RE.test(text)) {
    return {
      sanitized: true,
      replyText: isEn
        ? "Please note: the bookkeeping draft has not been staged in the system yet. Please resend which transaction (or its exact journal number and new amount) you want to record or edit."
        : "Mohon maaf, draf perubahan tersebut belum tersimpan di antrean konfirmasi sistem karena target transaksi belum cocok. Mohon sebutkan nomor jurnal atau keterangan & nominal transaksi yang ingin diubah/dicatat ya.",
    };
  }

  if (!params.executedByBackend && params.blockFakeSaveClaims && FAKE_MUTATION_CLAIM_RE.test(text)) {
    return {
      sanitized: true,
      replyText: !isOwnerAssistant
        ? isEn
          ? "Sorry, no transaction was saved because financial bookkeeping can only be recorded by the verified Business Owner through the Assistant persona."
          : "Mohon maaf, belum ada transaksi yang tercatat ke pembukuan karena fitur pencatatan keuangan hanya tersedia untuk Pemilik Usaha terverifikasi melalui mode Asisten."
        : isEn
          ? "Please note: no bookkeeping record was actually modified, saved, or reversed yet because the action was not confirmed through the system. Please state the exact journal number or say 'reset all transactions' so I can show the official confirmation prompt."
          : "Mohon maaf, **belum ada transaksi yang benar-benar tersimpan, berubah, ataupun dibatalkan** di database karena perintah tadi tidak melalui antrean konfirmasi resmi sistem. Silakan ketik langsung nominal & keterangan transaksi atau ketik nomor jurnalnya agar saya tampilkan konfirmasi resmi (`Ya / Batal`) ya.",
    };
  }

  return { sanitized: false, replyText: text };
}
