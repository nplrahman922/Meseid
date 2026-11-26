# Integrasi Modul Keuangan (`finance`) dengan Sistem Billing & Kredit Dolar (USD)

> **Status Dokumen:** Catatan Penyelarasan Keuangan, Akuntansi, & Billing (*Pre-Implementation Blueprint*).  
> **Dokumen Induk:**  
> - [rancangan-pembayaran-dan-kredit-usd.md](../billing/rancangan-pembayaran-dan-kredit-usd.md)  
> - [rancangan-pola-mcp-pembukuan.md](../documents/rancangan-pola-mcp-pembukuan.md)  
> - [rancangan-mcp-dokumen-guardrail-dan-pricing-usd.md](../../../../docs/rancangan-mcp-dokumen-guardrail-dan-pricing-usd.md)

---

## 1. Pemisahan Mutlak: Pembukuan Usaha Tenant vs Billing Platform

Dalam modul keuangan Meseid, terdapat dua domain finansial yang **dilarang keras tercampur**:

1. **Domain Akuntansi Usaha Tenant (`modules/finance/`):**
   - Tabel: `accounts`, `jurnal_umum`, `jurnal_baris`, `buku_kas`, `buku_pembantu`, `fixed_assets`, `transaction_evidences`, serta view/fungsi laporan (`004`–`009`, `038`–`040`).
   - Mencatat transaksi operasional bisnis milik UMKM (penjualan, pembelian, kas, utang/piutang, penyusutan aset, helper SPT) dalam **IDR**.
   - Terikat penuh pada Multi-Tenant RLS `withOwnerContext`.
2. **Domain Billing & Kredit AI Platform (`modules/billing/`):**
   - Tabel: `plans`, `plan_prices`, `topup_packages`, `subscriptions`, `payment_history`, `credit_wallets`, `credit_ledger`, `fx_rates`, dan `token_usage_logs`.
   - Mencatat pembayaran langganan Pro / Top-Up kredit AI dari owner ke Meseid lewat Midtrans (IDR dengan *Checkout Quote Lock*) serta konsumsi biaya AI (**USD**).
   - **Aturan Keterpisahan:** Pembayaran langganan atau top-up kredit Meseid via Midtrans **tidak** otomatis diposting ke `jurnal_umum` atau `buku_kas` usaha tenant agar laporan laba rugi toko tetap murni (kecuali kelak owner mencatat biaya langganan secara sadar melalui alur pembukuan).

---

## 2. Penguncian Fitur Keuangan Lanjutan (MCP & Ekspor) ke Paket Pro

Sesuai cetak biru MCP Pembukuan:
- **Paket Gratis (`gratis`):**
  - Hanya mendukung pencatatan teks dasar via `nemotron-free` (termasuk audit Guardrail `openai/gpt-4o-mini` dalam batas kuota harian Free).
  - **Tidak memiliki akses** ke fitur MCP Pembukuan 4 Template Google Sheets (`01`–`04`), CRUD terlacak (`finance_sheet_row_map`), scan struk/nota OCR (`Manajemen_Bukti`), maupun ekspor arsip laporan PDF/Excel berfilter tanggal (`05 - Arsip Ekspor Laporan`).
- **Paket Pro (`pro` — \$5.00/bln atau \$50.00/thn, include \$2.00 kredit AI):**
  - Fitur MCP Pembukuan & Ekspor Keuangan **hanya aktif** apabila **ketiga kondisi terpenuhi sekaligus (*AND / Fail-Closed*)**:
    1. `persona === "assistant"`
    2. `access.isVerifiedOwner === true` *(termasuk pada chat privat dengan menutup celah di `chat.service.ts` baris 63)*
    3. `getOwnerSubscriptionTierAction(tx, ownerId).is_pro === true`
  - **Jika Saldo Kredit Pro Habis (`<= $0.00`):** Model bot otomatis fallback ke `nemotron-free` dan pilihan model Pro dikunci sampai top-up/pengisian dana kembali. Konsekuensinya, fitur OCR nota & Voice Note berbayar nonaktif sementara, sedangkan operasi ekspor deterministik di Dashboard Web yang tidak memanggil AI berbayar tetap mengikuti status langganan Pro aktif.
  - Pembelian **Top-Up Kredit Dolar (`$3 / $5 / $10 / $25`)** saja tanpa langganan Pro aktif **tidak** membuka akses MCP Pembukuan maupun ekspor Google Sheets/PDF/Excel.

---

## 3. Konsumsi Kredit USD pada Fitur AI Keuangan

Setiap operasi AI di modul keuangan/dokumen wajib mencatat `provider_cost_usd` ke `token_usage_logs` dan memotong saldo kredit USD (`provider_cost_usd × 1.25`) secara atomik:
- **Chat Pembukuan Owner (Generator + `GuardrailService` `gpt-4o-mini` + Auto-Refinement):** dicatat dengan `feature = 'chat'` / `'guardrail'`.
- **OCR Struk / Nota Belanja / Bukti Transfer (`Manajemen_Bukti`):** dicatat dengan `feature = 'ocr'`.
- **Transkripsi Voice Note Pesanan / Catat Kas (`AudioTranscriber`):** dicatat dengan `feature = 'audio'`.
- **Pembuatan / Analisis Laporan & Ekspor Berbantuan AI:** dicatat dengan `feature = 'report'`.
- Operasi deterministik murni di PostgreSQL (`fn_trial_balance`, `fn_income_statement`, `fn_balance_sheet`, `fn_financial_ratios`, render lokal `exceljs`/`pdfmake`, dan sync sel via Google Sheets API) **tidak memakan biaya token AI** (`$0.00`).

---

## 4. Transparansi Untung-Rugi Platform (Admin Finance / P&L)

Dengan menyatukan `payment_history` (uang masuk Midtrans dalam IDR + `fx_rate_locked`), `credit_ledger` (kredit USD yang diberikan vs dipotong), dan `token_usage_logs` (`provider_cost_usd` riil dari Vercel AI Gateway), modul admin dapat menghitung **Margin Kotor Platform** secara eksak:
- **Total Pendapatan Bruto:** dari `payment_history` (`status IN ('settlement', 'capture')`) setelah fee Midtrans.
- **Total HPP AI Riil:** `SUM(provider_cost_usd)` pada `token_usage_logs` (termasuk beban Guardrail akun Gratis yang ditanggung platform).
- **Sisa Kewajiban Kredit Aktif:** total `included_balance_usd + topup_balance_usd` seluruh tenant di `credit_wallets`.
