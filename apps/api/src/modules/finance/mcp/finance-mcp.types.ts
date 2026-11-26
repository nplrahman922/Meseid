import type { FinanceChannel } from "../keuangan.types";

export type FinanceMcpToolName =
  | "finance_record_transaction"
  | "finance_search_entries"
  | "finance_update_entry"
  | "finance_delete_or_reverse"
  | "finance_confirm_pending"
  | "finance_query_report"
  | "finance_update_tax_ntpn"
  | "finance_export_period_report"
  | "doc_list_or_read"
  | "doc_create_from_template"
  | "doc_patch_or_revert";

export type FinanceReportSection =
  | "net_profit"
  | "cash_bank"
  | "debt_receivables"
  | "assets"
  | "equity_capital"
  | "journals"
  | "ratios"
  | "full";

export interface FinanceMcpAttachment {
  file_name: string;
  mime_type: string;
  data_base64: string;
  document_id?: string;
  version_no?: number;
}

export interface ValidatedFinanceMcpCall {
  tool: FinanceMcpToolName;
  args: Record<string, any>;
}

export interface FinanceMcpContext {
  ownerId: string;
  userId: string;
  persona: "assistant" | "admin";
  isVerifiedOwner: boolean;
  channel: FinanceChannel;
  chatId: string;
  senderId: string;
  senderName?: string;
  responseLanguage?: string;
  userMessage?: string;
}

export interface FinanceMcpExecutionResult {
  handled: boolean;
  blockedReason?: "ADMIN_PERSONA" | "NOT_VERIFIED_OWNER" | "PRO_REQUIRED" | "INVALID_CONTRACT";
  replyText: string;
  pendingActionId?: string;
  requiresConfirmation?: boolean;
  requiresDisambiguation?: boolean;
  attachments?: FinanceMcpAttachment[];
  executedTool?: FinanceMcpToolName;
  resultData?: any;
}

const DOC_FIELDS_SCHEMA = {
  type: "object",
  description: "Data isi dokumen terstruktur (untuk kwitansi/receipt: nama pembayar/klien masuk ke recipient.name).",
  properties: {
    docNumber: { type: "string", description: "Nomor dokumen opsional (otomatis dibuat jika kosong)." },
    issueDate: { type: "string", description: "Tanggal terbit / pembayaran format YYYY-MM-DD (default hari ini)." },
    dueDate: { type: "string", description: "Tanggal jatuh tempo YYYY-MM-DD (opsional, untuk invoice/quotation)." },
    recipient: {
      type: "object",
      description: "Data pihak pembayar / pembeli / klien penerima dokumen.",
      properties: {
        name: { type: "string", description: "Nama lengkap pembayar / klien / penerima (WAJIB untuk buat baru)." },
        company: { type: "string" },
        phone: { type: "string" },
        address: { type: "string" },
        email: { type: "string" },
      },
      required: ["name"],
    },
    items: {
      type: "array",
      description: "Daftar rincian layanan atau barang (minimal 1 item saat membuat dokumen baru).",
      items: {
        type: "object",
        properties: {
          name: { type: "string", description: "Nama layanan / barang (mis. Jastip Makanan)." },
          qty: { type: "number", description: "Jumlah kuantitas (default 1)." },
          unit: { type: "string", description: "Satuan opsional (mis. pcs, paket, unit)." },
          unitPrice: { type: "number", description: "Harga satuan / nominal dalam Rupiah (angka bulat, mis. 200000)." },
        },
        required: ["name", "unitPrice"],
      },
    },
    discount: { type: "number" },
    taxRatePercent: { type: "number" },
    paymentStatus: { type: "string", enum: ["paid", "partial", "unpaid"] },
    paymentMethod: { type: "string", description: "Metode pembayaran (mis. Transfer, Tunai, QRIS)." },
    notes: { type: "string" },
  },
} as const;

export const FINANCE_MCP_TOOL_DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "finance_record_transaction",
      description: "Catat satu atau beberapa transaksi kas, setoran modal (3101), rekening bank (1102), utang/piutang, aset tetap (1201), atau struk OCR.",
      parameters: {
        type: "object",
        properties: {
          entryKind: { type: "string", enum: ["cash_or_journal", "credit_subledger", "asset", "settle_subledger"] },
          txDate: { type: "string", description: "Tanggal YYYY-MM-DD" },
          description: { type: "string" },
          amount: { type: "number" },
          claimedAmount: { type: "number" },
          debitAccountCode: { type: "string", description: "Kode akun Debit (Pengeluaran: 6102/5101; Kas tunai: 1101; Bank/transfer: 1102; Aset Tetap: 1201)" },
          creditAccountCode: { type: "string", description: "Kode akun Kredit (Kas: 1101; Bank: 1102; Modal Pemilik: 3101; Pendapatan: 4101; Utang: 2101)" },
          txType: { type: "string", enum: ["expense", "income"], description: "Jenis arus transaksi: expense (pengeluaran/beli) atau income (pemasukan/jual/modal)" },
          partyName: { type: "string" },
          partyType: { type: "string", enum: ["supplier", "customer"] },
          dueDate: { type: "string" },
          subledgerId: { type: "string" },
          assetName: { type: "string" },
          usefulLifeMonths: { type: "integer", description: "Masa manfaat aset dalam bulan (misal 6 tahun = 72, 4 tahun = 48)" },
          residualValue: { type: "number" },
          items: {
            type: "array",
            description: "Gunakan array items bila Owner mengirim beberapa transaksi/aset sekaligus dalam 1 pesan.",
            items: {
              type: "object",
              properties: {
                entryKind: { type: "string", enum: ["cash_or_journal", "credit_subledger", "asset"] },
                txDate: { type: "string" },
                description: { type: "string" },
                amount: { type: "number" },
                debitAccountCode: { type: "string" },
                creditAccountCode: { type: "string" },
                txType: { type: "string", enum: ["expense", "income"] },
                assetName: { type: "string" },
                usefulLifeMonths: { type: "integer" },
                residualValue: { type: "number" },
                partyName: { type: "string" },
                dueDate: { type: "string" },
              },
              required: ["description", "amount"],
            },
          },
          ocrReceipt: {
            type: "object",
            properties: {
              receiptAmount: { type: "number" },
              ocrConfidence: { type: "number" },
              merchantName: { type: "string" },
              receiptNo: { type: "string" },
              receiptDate: { type: "string" },
            },
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "finance_search_entries",
      description: "Cari jurnal, utang/piutang, atau aset berdasarkan kata kunci/tanggal untuk disambiguasi.",
      parameters: {
        type: "object",
        properties: {
          q: { type: "string" },
          targetType: { type: "string", enum: ["journal", "subledger", "asset"] },
          from: { type: "string" },
          to: { type: "string" },
          status: { type: "string" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "finance_update_entry",
      description: "Ubah dueDate/atribut aset (Jalur 1), verifikasi bukti OCR, atau koreksi nominal jurnal (Jalur 2).",
      parameters: {
        type: "object",
        properties: {
          targetType: { type: "string", enum: ["journal", "subledger", "asset", "evidence"] },
          targetId: { type: "string" },
          query: { type: "string" },
          dueDate: { type: "string" },
          usefulLifeMonths: { type: "integer" },
          residualValue: { type: "number" },
          assetName: { type: "string" },
          newAmount: { type: "number" },
          debitAccountCode: { type: "string", description: "Kode akun Debit (untuk Pengeluaran/Beli pakai 6102/5101; untuk Pemasukan/Terima pakai 1101/1102)" },
          creditAccountCode: { type: "string", description: "Kode akun Kredit (untuk Pengeluaran/Beli pakai 1101/1102; untuk Pemasukan pakai 4101)" },
          txType: { type: "string", enum: ["expense", "income"], description: "Jenis arus transaksi: expense (pengeluaran/beli) atau income (pemasukan/jual)" },
          reason: { type: "string" },
        },
        required: ["targetType"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "finance_delete_or_reverse",
      description: "Batalkan satu transaksi (via journalId/query) atau reset semua transaksi aktif (resetAll: true) dengan jurnal pembalik (memerlukan konfirmasi Owner terlebih dahulu).",
      parameters: {
        type: "object",
        properties: {
          journalId: { type: "string" },
          query: { type: "string" },
          resetAll: { type: "boolean" },
          reason: { type: "string" },
          confirmed: { type: "boolean" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "finance_query_report",
      description:
        "Baca laporan keuangan read-only dari PostgreSQL. WAJIB isi `sections` sesuai bagian yang diminta Owner saja (jangan tampilkan semua ringkasan bila Owner hanya bertanya sebagian, misal untung bersih saja atau untung bersih + hutang + aset).",
      parameters: {
        type: "object",
        properties: {
          reportType: { type: "string", enum: ["laba_rugi", "neraca", "neraca_saldo", "rasio_der", "kas", "spt_annual", "aset"] },
          sections: {
            type: "array",
            items: {
              type: "string",
              enum: [
                "net_profit",
                "cash_bank",
                "debt_receivables",
                "assets",
                "equity_capital",
                "journals",
                "ratios",
                "full",
              ],
            },
            description:
              "Pilih bagian spesifik sesuai pertanyaan Owner: ['net_profit'] untuk untung/laba bersih saja; ['cash_bank'] untuk saldo kas/bank saja; ['debt_receivables'] untuk utang/piutang saja; ['assets'] untuk daftar aset tetap saja; ['equity_capital'] untuk modal; ['journals'] untuk daftar transaksi terbaru; ['ratios'] untuk rasio DER/profitabilitas; gabungkan (mis. ['net_profit','debt_receivables','assets']) jika meminta 2-3 hal; isi ['full'] HANYA bila meminta ringkasan keuangan lengkap.",
          },
          from: { type: "string" },
          to: { type: "string" },
          taxYear: { type: "integer" },
        },
        required: ["reportType"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "finance_update_tax_ntpn",
      description: "Perbarui status setor dan nomor NTPN Helper_SPT_Tahunan PP 55.",
      parameters: {
        type: "object",
        properties: {
          taxYear: { type: "integer" },
          monthNo: { type: "integer" },
          paymentStatus: { type: "string", enum: ["unpaid", "paid", "exempt_under_500m"] },
          ntpnCode: { type: "string" },
          paidAmount: { type: "number" },
          paidAt: { type: "string" },
          notes: { type: "string" },
        },
        required: ["taxYear", "monthNo", "paymentStatus"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "finance_export_period_report",
      description: "Ekspor laporan filter periode Tanggal A..B menjadi PDF atau Excel (.xlsx) untuk dikirim ke chat & Drive 05.",
      parameters: {
        type: "object",
        properties: {
          periodStart: { type: "string" },
          periodEnd: { type: "string" },
          format: { type: "string", enum: ["pdf", "xlsx"] },
          granularity: { type: "string", enum: ["auto", "daily", "weekly", "monthly", "annual"] },
        },
        required: ["periodStart", "periodEnd", "format"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "doc_list_or_read",
      description: "Cari atau baca detail & riwayat versi dokumen bisnis (invoice, quotation, receipt, laporan).",
      parameters: {
        type: "object",
        properties: {
          documentId: { type: "string" },
          kind: { type: "string", enum: ["invoice", "quotation", "receipt", "laporan", "struk", "lainnya", "inbound"] },
          q: { type: "string" },
          limit: { type: "integer" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "doc_create_from_template",
      description: "Buat dokumen bisnis terstruktur (invoice, quotation, atau kwitansi/receipt). Pada kwitansi, nama pembayar/klien masuk ke fields.recipient.name dan rincian layanan/nominal masuk ke fields.items.",
      parameters: {
        type: "object",
        properties: {
          templateKey: { type: "string", enum: ["invoice", "quotation", "receipt"] },
          title: { type: "string" },
          outputFormat: { type: "string", enum: ["pdf", "docx"] },
          fields: DOC_FIELDS_SCHEMA,
        },
        required: ["templateKey", "fields"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "doc_patch_or_revert",
      description: "Perbarui sebagian field dokumen (patch -> versi baru) atau kembalikan ke versi sebelumnya (revert -> versi baru).",
      parameters: {
        type: "object",
        properties: {
          documentId: { type: "string" },
          mode: { type: "string", enum: ["patch", "revert"] },
          fields: DOC_FIELDS_SCHEMA,
          targetVersionNo: { type: "integer" },
          title: { type: "string" },
          outputFormat: { type: "string", enum: ["pdf", "docx"] },
          changeNote: { type: "string" },
        },
        required: ["documentId"],
      },
    },
  },
] as const;
