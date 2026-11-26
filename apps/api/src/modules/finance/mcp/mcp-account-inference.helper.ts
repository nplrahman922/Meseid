const CAPITAL_CONTEXT_RE =
  /\b(?:modal\s*(?:awal|pemilik|usaha|disetor|tambahan)?|setoran\s*modal|penambahan\s*modal|ekuitas|equity|paid[- ]in\s*capital)\b/i;
const BANK_CONTEXT_RE =
  /\b(?:bank|rekening|rek\b|mandiri|bca|bri|bni|bsi|cimb|permata|danamon|transfer|tf\b|qris|va\b)\b/i;
const EXPLICIT_CASH_RE =
  /\b(?:tunai|cash|uang\s*laci|kas\s*(?:utama|kecil|kasir|tunai|tangan))\b/i;
const ASSET_CONTEXT_RE =
  /\b(?:aset\s*tetap|aset|laptop|komputer|pc|server|printer|scanner|mesin|kendaraan|motor|mobil|kulkas|ac\b|etalase|rak\b|peralatan|inventaris|furniture|meja|kursi)\b/i;
const OPERATIONAL_MAINTENANCE_RE =
  /\b(?:domain|hosting|vps|cloud|ssl|saas|langganan|subscription|aplikasi|software|lisensi|license|perpanjangan|renewal|servis|service|perbaikan|maintenance|listrik|tinta|kertas|bensin|bbm|sewa|pulsa|paket\s*data|kuota|ongkir|atk|materai|gaji)\b/i;

export interface InferredAccountCodes {
  entryKind: "cash_or_journal" | "credit_subledger" | "asset";
  rawDebitCode: string;
  rawCreditCode: string;
}

export function inferExpenseDirection(args: Record<string, any>, userMessage?: string): boolean {
  if (args.txType === "expense") return true;
  if (args.txType === "income") return false;
  const txt = `${args.description || ""} ${userMessage || ""}`;
  const hasIncome = /\b(?:terima|jual|penjualan|omzet|pendapatan|pemasukan|income|revenue)\b/i.test(txt);
  const hasExpense =
    /\b(?:beli|bayar|biaya|beban|keluar|expense|ongkir|listrik|gaji|materai|atk|buku|kopi|makan|transport|sewa|servis|perlengkapan|bahan)\b/i.test(
      txt
    );
  return hasExpense && !hasIncome;
}

/**
 * Menentukan & menormalkan jenis entri (`cash_or_journal` / `credit_subledger` / `asset`) serta kode akun Debit/Kredit
 * agar setoran Modal (`3101`), rekening Bank (`1102`), dan perolehan Aset Tetap (`1201`) tidak nyasar ke Kas/Pendapatan.
 */
export function inferRecordAccountCodes(
  args: Record<string, any>,
  userMessage?: string
): InferredAccountCodes {
  const combinedText = `${args.description || ""} ${args.assetName || ""} ${userMessage || ""}`;
  const itemText = `${args.description || ""} ${args.assetName || ""}`;
  const explicitDebit = String(args.debitAccountCode || "").trim();
  const explicitCredit = String(args.creditAccountCode || "").trim();

  const isCredit = args.entryKind === "credit_subledger" || Boolean(args.dueDate && args.partyName);
  const isCapital = CAPITAL_CONTEXT_RE.test(combinedText) || explicitCredit === "3101";
  const itemHasBank = BANK_CONTEXT_RE.test(itemText);
  const itemExplicitlyCash = EXPLICIT_CASH_RE.test(itemText) && !itemHasBank;
  const isBank =
    explicitDebit === "1102" ||
    explicitCredit === "1102" ||
    itemHasBank ||
    (!itemExplicitlyCash && BANK_CONTEXT_RE.test(combinedText));
  const isAsset =
    args.entryKind === "asset" ||
    Boolean(args.assetName || args.usefulLifeMonths) ||
    (ASSET_CONTEXT_RE.test(itemText) && !OPERATIONAL_MAINTENANCE_RE.test(itemText));

  const cashAccount = isBank ? "1102" : "1101";

  if (isAsset) {
    const debit = explicitDebit && explicitDebit.startsWith("12") ? explicitDebit : "1201";
    let credit = explicitCredit;
    if (!credit || (isCapital && (credit === "4101" || credit === "1101" || credit === "1102"))) {
      credit = isCredit ? "2101" : isCapital ? "3101" : cashAccount;
    } else if (isCredit) {
      credit = "2101";
    }
    return { entryKind: "asset", rawDebitCode: debit, rawCreditCode: credit };
  }

  if (isCredit) {
    const isReceivable =
      args.partyType === "customer" ||
      explicitDebit === "1103" ||
      /\b(?:piutang|tagihan\s*pelanggan|jual\s*kredit|kasbon)\b/i.test(combinedText);
    if (isReceivable) {
      return {
        entryKind: "credit_subledger",
        rawDebitCode: explicitDebit || "1103",
        rawCreditCode: explicitCredit || "4101",
      };
    }
    return {
      entryKind: "credit_subledger",
      rawDebitCode: explicitDebit || "5101",
      rawCreditCode: explicitCredit || "2101",
    };
  }

  const isExpense = inferExpenseDirection(args, userMessage);

  if (isCapital && !isExpense) {
    const normalizedDebit =
      !explicitDebit || explicitDebit === "1101" || explicitDebit === "1102"
        ? cashAccount
        : explicitDebit;
    const normalizedCredit =
      !explicitCredit || explicitCredit === "4101" ? "3101" : explicitCredit;
    return {
      entryKind: "cash_or_journal",
      rawDebitCode: normalizedDebit,
      rawCreditCode: normalizedCredit,
    };
  }

  const defaultDebit = isExpense
    ? /\b(?:bahan|stok|kulak|persediaan|dagangan)\b/i.test(itemText)
      ? "5101"
      : "6102"
    : cashAccount;
  const rawDebitCode = explicitDebit
    ? explicitDebit === "1101" && isBank && !isExpense
      ? "1102"
      : explicitDebit
    : defaultDebit;
  const rawCreditCode =
    explicitCredit && !(explicitCredit === "1101" && isBank && isExpense)
      ? explicitCredit
      : rawDebitCode === "1101" || rawDebitCode === "1102"
        ? isCapital
          ? "3101"
          : "4101"
        : cashAccount;

  return { entryKind: "cash_or_journal", rawDebitCode, rawCreditCode };
}
