# Rancangan Arsitektur MCP Dokumen, Kebijakan AI Guardrail, & Skema Pricing Kredit Dolar (USD)

> **Status Dokumen:** Cetak Biru / Analisis Pra-Implementasi (*Design Only — Belum Ada Perubahan Kode*).  
> Dokumen ini melanjutkan [rancangan-pola-mcp-pembukuan.md](../apps/api/src/modules/documents/rancangan-pola-mcp-pembukuan.md) dan [prinsip-implementasi-dokumen-chat.md](../apps/api/src/modules/documents/prinsip-implementasi-dokumen-chat.md) dengan menyelaraskan:
> 1. Hasil audit kesesuaian database PostgreSQL (`001`–`040`) & 4 Template Excel (15 tab).
> 2. Kebijakan **AI Guardrail Judge (`openai/gpt-4o-mini`)** pada Paket Gratis maupun Paket Pro.
> 3. Transisi model penagihan dari **Rupiah/Token** (`010_billing_plans.sql`) ke **Langganan Tetap Dolar (USD) + Top-Up Kredit Dolar**.

---

## 1. Kebijakan Model AI & Guardrail (Paket Gratis vs Paket Pro)

### A. Mengapa Guardrail Judge Wajib Memakai `openai/gpt-4o-mini` (Bukan Model Gratis)
Berdasarkan hasil pengujian empiris proyek ([racikan_parameter_bot_pro.md](../racikan_parameter_bot_pro.md) dan [guardrail.service.ts](../apps/api/src/modules/chat/guardrail.service.ts)):
- Model gratis (`nvidia/nemotron-3.5-lightning-free` dan model free lainnya) **tidak cukup konsisten** untuk berperan sebagai *Secondary Critic / Auditor Judge*. Model gratis sering gagal mendeteksi kebocoran data rahasia internal (*anti-leakage*), kebocoran monolog *Chain-of-Thought* (`<think>` / monolog bahasa Inggris), pelanggaran bahasa (*auto* vs *strict*), maupun kesalahan format JSON mentah.
- Oleh karena itu, **arsitektur resmi Meseid menetapkan pemisahan peran sebagai berikut**:

| Lapisan AI | Paket Gratis (`gratis`) | Paket Pro (`pro`) | Keterangan |
| :--- | :--- | :--- | :--- |
| **Primary Generator AI** (Penjawab Utama) | `nvidia/nemotron-3.5-lightning-free` (Gratis) | Pilihan preset Pro: `google/gemini-2.5-flash`, `google/gemini-3.8-flash`, `google/gemini-2.5-pro`, `openai/gpt-4o`, `alibaba/qwen3.8-omni-flash`, `perplexity/sonar`, dll. | Paket Gratis tetap memakai model generator gratis agar biaya utama terkendali. |
| **Secondary Guardrail Judge** (`GuardrailService`) | **`openai/gpt-4o-mini`** (Berbayar, ditanggung platform dalam batas kuota harian) | **`openai/gpt-4o-mini`** (Dihitung dalam konsumsi kredit Pro) | Menjamin keamanan pelanggan, anti-kebocoran modal/dapur usaha, dan format bersih di **semua** paket. |
| **Multimodal (Vision OCR & Audio VN)** | **Nonaktif** | **Aktif** (sesuai kapabilitas preset) | Foto struk/nota dan Voice Note hanya diproses pada Paket Pro. |
| **MCP Dokumen & Pembukuan Sheets/PDF/Excel** | **Nonaktif** (*Fail-Closed*) | **Aktif** (khusus `persona === "assistant"` + `isVerifiedOwner === true`) | Pencatatan teks dasar tetap bisa di DB, tetapi MCP 4 Template Sheets, CRUD terlacak, & ekspor PDF/Excel khusus Pro. |

### B. Analisis Biaya Guardrail `openai/gpt-4o-mini` di Paket Gratis
Agar penggunaan `openai/gpt-4o-mini` sebagai Guardrail pada Paket Gratis tetap aman secara bisnis (tidak boncos):
- Estimasi tarif referensi `openai/gpt-4o-mini`: ~**`$0.15` / 1M token input** dan ~**`$0.60` / 1M token output**.
- Rata-rata 1 kali audit Guardrail (`~1.500` token input + `~150` token output):
  $$\text{Biaya/audit} \approx (1.500 \times \$0.00000015) + (150 \times \$0.00000060) = \$0.000225 + \$0.000090 = \mathbf{\$0.000315}$$
  *(Sekitar Rp 5 per chat pada kurs Rp 16.000/USD).*
- Dengan batas kuota harian Paket Gratis saat ini (`10.000` token/hari atau ~4–6 percakapan/hari, ~120–150 percakapan/bulan jika aktif penuh setiap hari), biaya Guardrail per pengguna Gratis aktif penuh hanya sekitar **`$0.04 – $0.06` per bulan**.
- **Pengaman Tambahan (Anti-Abuse Free Tier):**
  1. Pertahankan `daily_token_limit` harian pada Paket Gratis (misal `10.000` token/hari atau cap jumlah audit harian, misal maks. `25` panggilan AI/hari per tenant Gratis).
  2. Gunakan *Deterministic Circuit Breaker* (`CircuitBreakerEvaluator`, `CustomerScopeChecker`, `InspectContentAction`) sebelum memanggil `openai/gpt-4o-mini` — pola ini sudah ada di `guardrail.service.ts` dan menghemat panggilan Judge untuk kasus pelanggaran yang jelas.

---

## 2. Transisi ke Sistem Harga Dolar (USD) & Kredit Dolar

### A. Mengapa Kredit Dolar (`USD`) Lebih Sehat daripada Kuota Token Flat?
Pada skema lama (`010_billing_plans.sql`), Paket Pro mematok kuota **`2.000.000` token/bulan** (`Rp 49.000/bln`) dan top-up **`100.000` token** (`Rp 20.000`). Skema berbasis *jumlah token mentah* memiliki kelemahan fatal ketika user bebas memilih model:
- `openai/gpt-4o` biayanya **~16x–20x lebih mahal** per token dibanding `openai/gpt-4o-mini` dan **~8x–10x lebih mahal** dibanding `google/gemini-2.5-flash`.
- Jika user memakai `gpt-4o` + Vision OCR untuk `2.000.000` token, biaya modal API bisa menembus `$8–$15` sementara harga langganan lama hanya `Rp 49.000` (~`$3.06`) → **rugi di setiap user aktif**.

Dengan **Kredit Dolar (`USD`)**:
- Setiap pemanggilan AI (Generator + Guardrail + Audio/Vision + Web Search) memotong saldo kredit berdasarkan **biaya riil USD model yang dipilih** × *platform multiplier* (misal `1.25x`–`1.30x` untuk menutup biaya payment gateway, selisih pajak/kurs, dan overhead gateway).
- User bebas memilih model super hemat (`gemini-2.5-flash` / `qwen3.8-omni-flash`) agar kreditnya awet ribuan chat, atau memilih model flagship (`gpt-4o` / `gemini-2.5-pro`) untuk kasus rumit dengan pemotongan saldo yang adil dan transparan.

---

### B. Rekomendasi Harga Langganan Tetap Paket Pro (USD)

Mempertimbangkan harga lama (`Rp 49.000/bln`), fitur baru (**MCP Pembukuan 4 Template Google Sheets**, **Ekspor PDF/Excel periode A–B**, **OCR Struk**, **Voice Note**, **Web Search**, **5 Kanal**, dan **Guardrail `gpt-4o-mini`**), serta struktur fee payment gateway internasional/lokal (~2,9% + `$0.30` atau ~Rp 4.500):

| Opsi Tier | Harga Bulanan | Harga Tahunan (Hemat 2 Bln / ~17%) | Kredit AI Bulanan (*Included Allowance*) | Margin Platform Bersih / User / Bln | Evaluasi |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Opsi 1: Terlalu Murah** *(Dekat harga lama)* | `$3.50 / bln` | `$35.00 / thn` | `$1.00 / bln` | `~$2.10` | Kurang ideal. Kredit `$1.00` cepat habis jika user pakai `gpt-4o` atau banyak scan struk OCR; terasa terlalu sempit. |
| **Opsi 2: Sweet Spot (DIREKOMENDASIKAN)** | **`$5.00 / bln`** *(atau `$4.99`)* | **`$50.00 / thn`** *(atau `$49.90`)* | **`$2.00 / bln`** *(reset tiap bulan, tidak akumulasi)* | **`~$2.55 – $2.65`** *(setelah fee gateway)* | **Paling seimbang.** Masih sangat terjangkau untuk UMKM (~Rp 80rb/bln), memberi napas ~800–1.300 chat `gemini-2.5-flash` atau ~200–250 chat `gpt-4o` + Guardrail, serta menjaga margin tetap sehat. |
| **Opsi 3: Pro Plus / Bisnis Ramai** | `$9.00 / bln` | `$90.00 / thn` | `$4.50 / bln` | `~$3.90 – $4.00` | Cocok jika nanti ingin ada tier kedua (*Pro Business*) atau bila trafik grup WA usaha sangat tinggi. |

#### Ringkasan Kontrak Paket Langganan yang Disarankan:
1. **Paket Gratis (`gratis`) — `$0.00`:**
   - Primary AI: `nvidia/nemotron-3.5-lightning-free`.
   - Guardrail AI: `openai/gpt-4o-mini` (ditanggung platform, dibatasi kuota harian `10.000` token/hari atau maks. `25` request/hari).
   - Maks. 1 kanal, tanpa Vision/Audio/Web Search, tanpa MCP Google Sheets / Ekspor PDF-Excel.
2. **Paket Pro (`pro`) — `$5.00 / bulan` atau `$50.00 / tahun`:**
   - Akses penuh fitur platform: **MCP Pembukuan & Dokumen** (4 Template Google Sheets + Folder Arsip 05 + Ekspor PDF/Excel berfilter tanggal), Google Calendar & Drive sync, hingga 5 kanal aktif.
   - Akses seluruh model Pro (Vision OCR, Audio/VN, Web Search, Reasoning) + Guardrail `openai/gpt-4o-mini`.
   - Termasuk **Kredit AI Bulanan `$2.00 USD / bulan`** (otomatis di-reset setiap siklus tagihan bulanan; tidak di-rollover).

---

### C. Rekomendasi Paket Top-Up Kredit Dolar (USD)

> **Catatan Kritis Payment Gateway:**  
> Jangan menyediakan top-up `$1.00` jika menggunakan kartu kredit/Stripe/PayPal, karena biaya transaksi tetap (`$0.30 + 2.9%`) akan memakan **~32% dari nilai transaksi**. Nominal minimum yang sehat adalah **`$3.00`** atau **`$5.00`**.

| Nama Paket Top-Up | Harga Bayar User | Saldo Kredit AI yang Didapat | Masa Berlaku | Estimasi Pemakaian (`Gemini 2.5 Flash` + Guardrail) | Estimasi Pemakaian (`GPT-4o` + Guardrail) | Peran Produk |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **`credit_starter` (Hemat)** | **`$3.00`** | **`$3.00`** *(dengan usage multiplier `1.25x`)* | 90 hari | ~1.000 – 1.200 chat | ~240 – 300 chat | Tambah napas cepat di akhir bulan *(minimum aman fee gateway)*. |
| **`credit_standard` (Populer ⭐)** | **`$5.00`** | **`$5.00`** *(dengan usage multiplier `1.25x`)* | 90 hari | ~1.700 – 2.000 chat | ~400 – 500 chat | **Pilihan utama UMKM.** Setara 1x harga langganan bulanan, gampang diingat. |
| **`credit_growth` (Ramai)** | **`$10.00`** | **`$10.50`** *(bonus +$0.50)* | 90 hari | ~3.600 – 4.200 chat | ~840 – 1.050 chat | Untuk toko/kuliner dengan banyak grup WA & scan nota harian. |
| **`credit_scale` (Volume Tinggi)** | **`$25.00`** | **`$27.00`** *(bonus +$2.00)* | 180 hari | ~9.300 – 10.800 chat | ~2.160 – 2.700 chat | Untuk usaha besar atau multi-cabang. |

#### Aturan Main Kredit Dolar (Selaras dengan Arsitektur `010`–`011`):
1. **Urutan Pemotongan Saldo (*Consumption Priority*):**
   - Sistem **selalu memotong `Included Monthly Credit ($2.00)`** milik langganan Pro terlebih dahulu.
   - Jika jatah bulanan habis sebelum tanggal reset, sistem otomatis memotong **`Top-Up Credit` aktif** berdasarkan urutan kedaluwarsa terdekat / *FIFO* (`created_at ASC`).
2. **Pemisahan Ketat Hak Fitur vs Top-Up:**
   - Pembelian **Top-Up Kredit Dolar TIDAK otomatis mengaktifkan status Pro** (tidak membuka fitur MCP Dokumen/Sheets jika langganan Pro tidak aktif). Top-up hanya menambah saldo kuota pemakaian AI.
3. **Transparansi Mata Uang di DB (`micro_usd` / `numeric(12,6)`):**
   - Semua kalkulasi pemotongan kredit di backend dan biaya token AI disimpan murni dalam satuan **`USD` presisi 6 desimal** (`numeric(12,6)`) atau **integer `micro_usd`** (`1 USD = 1.000.000 micro_usd`) agar bebas error pembulatan *floating point*.

---

### D. Mekanisme Pembayaran Rupiah (IDR) dengan Kurs Real-Time USD/IDR

UMKM tetap melihat dan membayar tagihan dalam **Rupiah (IDR)** lewat Midtrans (QRIS, Virtual Account, E-Wallet), sedangkan jangkar (*anchor*) harga paket & saldo pemakaian AI di sistem tetap menggunakan **USD**.

#### 1. Alur Harga Dinamis Mengikuti Likuiditas Kurs
$$\text{Harga Bayar (IDR)} = \text{Round}\big(\text{Base Price (USD)} \times \text{Kurs USD/IDR Live} \times (1 + \text{FX Buffer \%})\big)$$

- **Contoh Simulasi (`Paket Pro Bulanan = $5.00`):**
  - Jika kurs USD/IDR turun menjadi **`Rp 16.500`** → harga aplikasi otomatis turun menjadi **`Rp 82.500`** *(atau `Rp 83.000`)*.
  - Jika kurs USD/IDR berada di **`Rp 17.000`** → harga aplikasi otomatis menjadi **`Rp 85.000`**.
  - Jika kurs USD/IDR naik menjadi **`Rp 19.000`** → harga aplikasi otomatis naik menjadi **`Rp 95.000`**.
- **Aturan Pembulatan Rapi (*Human-Friendly Rounding*):**
  - Pembulatan ke kelipatan **`Rp 500`** atau **`Rp 1.000` terdekat** (`ROUND(nominal / 500) * 500`), sehingga angka yang tampil di UI dan struk QRIS/VA selalu bersih (tidak muncul angka ganjil seperti `Rp 85.143`).
- **Opsional *FX Spread / Buffer* (`0%` – `1.5%`):**
  - Dapat dikonfigurasi lewat parameter admin/DB (default `0%` atau `1%`) untuk menutup selisih kurs beli/jual saat Meseid membayar tagihan API AI dalam USD.

#### 2. Sumber Kurs Real-Time & Perlindungan Kegagalan (*FX Oracle + Fallback*)
Untuk mencegah aplikasi error atau salah harga jika API kurs eksternal gangguan:
1. **Multi-Source FX Fetcher (Gratis & Berjenjang):**
   - **Sumber Utama:** Endpoint kurs *intra-day* / harian yang stabil (misal `open.er-api.com` / `frankfurter.app` / API kurs resmi yang disepakati).
   - **Sumber Cadangan (*Fallback*):** Provider kedua jika sumber utama *timeout* atau HTTP non-200.
2. **Cache Redis + Histori Audit PostgreSQL (`fx_rates`):**
   - Worker backend menyegarkan kurs secara berkala (misal setiap **10–15 menit**) ke **Redis (`fx:usd_idr:latest`)** dan menyimpan log ke tabel **`fx_rates`** (`pair = 'USD_IDR'`, `rate`, `source`, `fetched_at`).
3. **Anomaly / Circuit Breaker Guard (Wajib Ada!):**
   - Tolak pembaruan kurs otomatis apabila nilai berada di luar batas wajar (misal `< Rp 10.000` atau `> Rp 35.000`) atau berubah ekstrem `> ±10%` dalam satu kali tarikan.
   - Jika ditolak, catat peringatan ke tabel `alerts` / `system_logs` dan tetap gunakan **kurs valid terakhir** dari `fx_rates`.

#### 3. Penguncian Kurs Saat Checkout (*Checkout Quote Lock* — Anti-Mismatch Webhook!)
Pada arsitektur lama ([011_quota_functions.sql](../apps/api/src/db/migrations/011_quota_functions.sql#L227-L229)), `fn_activate_subscription` membandingkan `payment_history.gross_amount` langsung dengan `plan_prices.price`. **Jika kurs berubah saat user sedang dalam perjalanan membayar QRIS/VA, webhook Midtrans akan ditolak bila tidak dikunci!**

Solusi baku yang wajib diterapkan:
1. **Saat User Klik Checkout:** Backend membaca kurs live (`R_locked`), menghitung `locked_amount_idr`, lalu membuat transaksi Midtrans dan menyimpannya ke `payment_history` bersama metadata penguncian:
   - `base_price_usd`: misal `5.00`
   - `fx_rate_locked`: misal `17000`
   - `locked_amount_idr`: misal `85000`
   - `fx_locked_at` & `quote_expires_at` (selaras dengan *expiry time* pembayaran Midtrans, misal 15–30 menit).
2. **Saat Webhook Midtrans `settlement` Masuk:**
   - `fn_activate_subscription()` memvalidasi signature Midtrans **dan** mencocokkan `v_pay.gross_amount == (v_pay.metadata->>'locked_amount_idr')::numeric`, **bukan** membandingkan dengan kurs live detik webhook datang.
   - Setelah valid, langganan Pro aktif dan **kredit AI yang dikreditkan tetap sebesar `$2.00` (atau `$5.00` untuk top-up) dalam USD murni**.
3. **Tampilan di UI Dashboard (`Langganan`):**
   - Menampilkan harga dalam **Rupiah live** beserta keterangan kecil transparan, misal:  
     `Rp 85.000 / bulan` · *(Acuan $5.00 USD · Kurs terkini Rp 17.000/$)*
   - Menampilkan sisa kredit AI dalam **USD + estimasi Rupiahnya**, misal:  
     `Sisa Kredit AI: $1.85 (~Rp 31.450)`

---

## 3. Penyelarasan Arsitektur MCP Dokumen terhadap Database Saat Ini

Berdasarkan audit migrasi `001`–`040` dan kode `apps/api/src/modules/`, berikut rencana perubahan terukur yang **perlu disiapkan** saat nanti masuk ke tahap implementasi:

### A. Pemetaan 4 Template (15 Tab) ke Database & Hak Mutasi MCP
Sesuai pemeriksaan isi [contoh-dokumen-keuangan-meseid.xlsx](../apps/api/src/modules/documents/contoh-dokumen-keuangan-meseid.xlsx):

| Template | Tab di Dalamnya | Sumber Tabel/View/Fungsi PostgreSQL | Hak Operasi MCP |
| :--- | :--- | :--- | :--- |
| **01. Kas & Transaksi Harian** | `Data_Jurnal`, `Buku_Kas`, `Manajemen_Bukti` | `jurnal_umum`, `jurnal_baris`, `buku_kas`, `transaction_evidences`, `manajemen_bukti_transaksi` | **Create / Read / Koreksi Terkendali** |
| **02. Utang, Piutang & Aset** | `Buku_Utang`, `Buku_Piutang`, `Utang_Piutang`, `Buku_Aset_Tetap` | `buku_pembantu`, `parties`, `subledger_aging`, `fixed_assets`, `fn_fixed_assets_schedule` | **Create / Read / Update Pelunasan & Aset** |
| **03. Laporan Keuangan** | `Buku_Besar`, `Neraca_Saldo`, `Matriks_Mingguan`, `Pendapatan_Bulanan`, `Bulanan_Komparatif`, `Tahunan_12_Bulan`, `Analisis_DER` | `buku_besar`, `fn_trial_balance`, `fn_monthly_revenue_breakdown`, `fn_income_statement`, `fn_balance_sheet`, `fn_financial_ratios` | **Read-Only + Auto-Refresh (Debounced)** |
| **04. Pajak & Helper SPT** | `Helper_SPT_Tahunan` | `owners` (NPWP & skema pajak), `fn_spt_annual_summary` | **Read Snapshot + Update Kolom Catatan/NTPN Saja** |
| **05. Arsip Ekspor Laporan** | File `.pdf` & `.xlsx` hasil filter tanggal `A` s.d. `B` | `documents`, `document_versions` + Storage Lokal + Google Drive (`drive.file`) | **Create Archive / Read / Download / Kirim ke Chat** |

### B. Penyesuaian Skema Database yang Diperlukan (Rencana Migrasi Berikutnya)
1. **Penyempurnaan Tabel `documents` & `document_versions` (`013`):**
   - Ubah `documents.drive_file_id` menjadi **nullable** (agar penyimpanan lokal bekerja walau Google Drive belum ditautkan).
   - Tambahkan kolom metadata operasional pada `documents` (`report_scope`, `period_start`, `period_end`, `local_path`, `file_size_bytes`, `status`).
   - Tambahkan kolom audit snapshot pada `document_versions` (`snapshot_json`, `diff_summary`, `source_channel`, `local_path`, `file_size_bytes`).
2. **Tabel Baru Pelacakan Google Sheets:**
   - `finance_sheet_bindings` (`owner_id`, `fiscal_year`, `drive_root_folder_id`, `export_folder_id`, `sheet_01_id`..`sheet_04_id`).
   - `finance_sheet_row_map` (`owner_id`, `entity_type`, `entity_id`, `journal_id`, `ref_code`, `spreadsheet_id`, `sheet_name`, `last_known_row`, `row_checksum`).
3. **Penanganan Aturan Immutability Jurnal (`trigger_prevent_journal_mutation` di `005`):**
   - Karena PostgreSQL memblokir `UPDATE`/`DELETE` langsung pada `jurnal_umum` & `jurnal_baris`:
     - **Koreksi / Pembatalan transaksi yang sudah terposting** diperlakukan lewat `fn_reverse_journal()` + posting jurnal koreksi baru (atau konfirmasi dulu lewat `pending_actions` sebelum diposting final ke `jurnal_umum`), sehingga jejak audit akuntansi tidak pernah rusak.
     - Untuk sinkronisasi ke Google Sheets, baris yang di-*reverse* diberi penanda jelas atau di-render ulang rapi dari PostgreSQL tanpa memutus rumus saldo berjalan (`#REF!`).
4. **Penyesuaian Tabel Billing & Kurs Real-Time (`010`–`012`):**
   - **`plans` & `plan_prices`:** simpan `base_price_usd` sebagai jangkar dolar (`$5.00` bulanan / `$50.00` tahunan) serta `monthly_credit_usd` (`$2.00`).
   - **`topup_packages` & `token_topups` (atau `credit_topups`):** simpan `base_price_usd` & `credit_usd_amount` (`$3`, `$5`, `$10`, `$25`), plus fungsi potong saldo atomik berbasis USD (`fn_consume_credit_usd`).
   - **`fx_rates` (Tabel Baru):** menyimpan riwayat kurs `USD_IDR` (`rate`, `source`, `spread_pct`, `fetched_at`, `is_valid`) dengan fallback & anomaly guard.
   - **`payment_history` & `fn_activate_subscription`:** wajib mengunci `locked_amount_idr` + `fx_rate_locked` saat checkout agar perubahan kurs di tengah proses bayar Midtrans tidak membatalkan *settlement*.
   - **`ai_models` & `token_usage_logs`:** simpan tarif `price_input_per_1m` & `price_output_per_1m` langsung dalam **USD** (menghapus hardcode `USD_TO_IDR = 16000` di `model-sync.ts`).

### C. Pengaman Eksekusi Chat & Pipeline (`chat.service.ts` & `gateway-client.ts`)
1. **Perbaikan Guard Owner di Chat Privat:**
   - Pastikan akses MCP Dokumen/Pembukuan wajib memenuhi **3 syarat AND (`persona === "assistant"` AND `access.isVerifiedOwner === true` AND `tier === "pro"`)**, termasuk pada chat privat (menutup celah di `chat.service.ts` baris 63 yang saat ini hanya mengecek `persona === "assistant"` pada chat non-grup).
2. **Kontrak Skill Dinamis + Tool Loop:**
   - Suntikkan berkas skill Markdown pembukuan/dokumen **hanya** saat 3 syarat terpenuhi dan pesan relevan.
   - Siapkan *tool execution loop* di `ai.adapter` untuk model Pro yang mendukung `tool_calls` (dan fallback JSON terstruktur yang aman), serta dukungan lampiran dokumen (`pdf`/`xlsx`/`docx`) di `MediaPreprocessor` dan pengiriman file balik ke `apps/bot`.

---

## 4. Checklist Tahapan Sebelum Menulis Kode

1. **Finalisasi Keputusan Harga USD & Kurs:** Konfirmasi apakah memakai Opsi 2 (**`$5/bulan`, `$50/tahun`, include `$2.00` kredit AI bulanan**, plus top-up **`$3 / $5 / $10 / $25`**) yang dikonversi otomatis ke Rupiah saat tampil & checkout Midtrans, serta apakah perlu `fx_spread_pct` (misal `0%` murni kurs tengah atau `1%` buffer).
2. **Finalisasi Sumber Kurs & Interval Sync:** Konfirmasi provider API kurs (primary + fallback), interval refresh (misal tiap 10–15 menit ke Redis + tabel `fx_rates`), serta pembulatan harga IDR (kelipatan `Rp 500` atau `Rp 1.000`).
3. **Finalisasi Kebijakan Koreksi Transaksi MCP:** Konfirmasi bahwa edit/hapus transaksi dari chat memakai alur **`pending_actions` (sebelum final) + `fn_reverse_journal` (setelah final)**.
4. **Setelah Disetujui:** Baru kita lanjut menyusun migrasi database (`041_*.sql`), modul `apps/api/src/modules/finance/` & `documents/`, integrasi `drive.file`, sinkronisasi kurs USD/IDR, dan pembaruan UI Dashboard (`Dokumen`, `Keuangan`, `Langganan`).
