# Studi Kasus Teknis, Edge Case, & Mekanisme Pemulihan MCP Dokumen (Meseid)

Dokumen ini merekam jawaban arsitektural terperinci untuk **4 skenario pengujian kritis** sebelum implementasi modul **MCP Dokumen & Pembukuan (SAK EMKM)**, selaras dengan [rancangan-arsitektur-mcp-dokumen-dan-oauth.md](./rancangan-arsitektur-mcp-dokumen-dan-oauth.md) dan aturan [AGENTS.md](../../../../AGENTS.md).

Matriks skenario pengujian lengkapnya (*60 Test Case*) tersedia pada dokumen pasangan: [matriks-test-case-mcp-dokumen.md](./matriks-test-case-mcp-dokumen.md).

---

## Kasus 1: Jumlah, Bentuk, & Struktur Dokumen Template Awal

### 1. Empat (4) Template Utama Google Sheets (SAK EMKM — Total 15 Tab)
Seluruh template acuan meletakkan header kolom pada **baris ke-5** dan **bebas *merged cells*** agar aman untuk Google Sheets API v4 (`spreadsheets.values.append` & *Header-Mapped Rows*):

| No | Nama Dokumen Template | Format | Tab yang Dimuat | Sifat Mutasi & Fungsi |
| :-: | :--- | :--- | :--- | :--- |
| **01** | `01 - Kas & Transaksi Harian` | Google Sheets | `Buku_Kas`, `Data_Jurnal`, `Manajemen_Bukti` (3 tab) | **CRUD Transaksi & Audit Bukti OCR:** Sumber seluruh jurnal (`Debit == Kredit`, nomor `JU-YYYYMM-XXXX`), mutasi akun `is_cash = true`, serta pencocokan nota/struk. |
| **02** | `02 - Utang, Piutang & Aset` | Google Sheets | `Buku_Utang`, `Buku_Piutang`, `Utang_Piutang`, `Buku_Aset_Tetap` (4 tab) | **CRUD Subledger & Aset Tetap:** Utang/piutang kredit, cicilan/pelunasan, *aging schedule*, serta penyusutan aset tetap. |
| **03** | `03 - Laporan Keuangan` | Google Sheets | `Buku_Besar`, `Neraca_Saldo`, `Matriks_Mingguan`, `Pendapatan_Bulanan`, `Bulanan_Komparatif`, `Tahunan_12_Bulan`, `Analisis_DER` (7 tab) | **Read-Only + Auto-Refresh:** Hasil proyeksi SQL (`fn_*`) & *Named Ranges* (`LABA_BERSIH_OKT`, `TOTAL_ASET_OKT`, `RASIO_DER_OKT`, `LABA_BERSIH_FY26`). |
| **04** | `04 - Pajak & Helper SPT` | Google Sheets | `Helper_SPT_Tahunan` (1 tab) | **Snapshot + Edit Terbatas NTPN:** Angka omzet/PPh PP 55/harta berasal dari `fn_spt_annual_summary`; mutasi hanya di kolom `Status Setor / Catatan NTPN` (*Named Ranges*: `TOTAL_OMZET_SPT_2026`, `ESTIMASI_PPH_SPT_2026`). |
| **05** | `05 - Arsip Ekspor Laporan` | Folder Drive | File `.pdf` & `.xlsx` per periode filter | **Arsip Tunggal Hasil Ekspor:** Terindeks juga pada tabel `documents` + `document_versions` (`kind = 'laporan'`). |

### 2. Bentuk Output Dokumen Ekspor & Template Bisnis Lain
* **Excel (`.xlsx` — Kertas Kerja):** [rancangan-template-excel-keuangan.md](./rancangan-template-excel-keuangan.md) & contoh [contoh-dokumen-keuangan-meseid.xlsx](./contoh-dokumen-keuangan-meseid.xlsx) — 15 tab kertas kerja tanpa blok tanda tangan dan tanpa *merged cells*.
* **PDF Laporan Resmi (`.pdf` — 4 Skala Periode):** [rancangan-template-pdf-keuangan.md](./rancangan-template-pdf-keuangan.md) & contoh [contoh-dokumen-keuangan-meseid.pdf](./contoh-dokumen-keuangan-meseid.pdf) — format hitam-putih monokrom korporat dengan blok tanda tangan resmi, terdiri dari mode `daily` (A4 Portrait), `weekly` (A4 Portrait/Landscape matriks 7 hari), `monthly` (A4 Portrait Laba Rugi & Neraca komparatif), dan `annual` (A4 Landscape matriks 12 bulan + Portrait Neraca Tahunan).
* **Dokumen Bisnis Umum (Google Docs / `.docx`):** Pada tahap ini baru terdefinisi prinsip skemanya di [prinsip-implementasi-dokumen-chat.md](./prinsip-implementasi-dokumen-chat.md) (Fase 2: Invoice, Surat Penawaran, Kwitansi); template fisiknya belum dibuat seperti 4 template Google Sheets SAK EMKM.

---

## Kasus 2: Alur & Logika Mengedit Kolom Utang/Piutang pada Suatu Aset (`Folder 02`)

Program memisahkan **PostgreSQL** (*Single Source of Truth*) dari **Google Sheets** (*proyeksi visual*). AI tidak pernah mengirim alamat sel statis; alur eksekusi dibagi menjadi **2 jalur** sesuai trigger database [005_finance_journal.sql](../../db/migrations/005_finance_journal.sql) dan [007_finance_functions.sql](../../db/migrations/007_finance_functions.sql):

### A. Jalur 1 — Edit Atribut Non-Jurnal (*Direct Update*)
Berlaku untuk perubahan kolom yang tidak mengubah angka debit/kredit jurnal asli, misalnya mengubah `due_date` pada `buku_pembantu`, atau mengubah `asset_name`, `useful_life_months`, `residual_value`, `status`, `disposal_date`, `notes` pada `fixed_assets`.
1. Sistem mencari entitas aset/utang yang cocok (`fixed_assets` + `buku_pembantu` via `purchase_journal_id -> jurnal_baris`).
2. Menjalankan `UPDATE` langsung di dalam transaksi `withOwnerContext(owner_id, user_id)`.
3. Untuk aset, backend menghitung ulang jadwal penyusutan via `fn_fixed_assets_schedule()` (`039`).
4. Sync Engine melacak baris target di file `02`, hanya memperbarui sel kolom input yang berubah (misal `Umur Manfaat`), sehingga kolom rumus (`Penyusutan/Bln`, `Nilai Buku`, `Saldo`) menghitung ulang dirinya sendiri di Sheets.

### B. Jalur 2 — Edit Nominal Uang / Akun / Tanggal Transaksi (*Immutable Ledger Flow*)
Berlaku misalnya ketika harga beli kredit suatu aset salah catat dari `Rp 10.000.000` menjadi `Rp 9.000.000`.
1. **Immutability Trigger (`005`):** Trigger `trigger_prevent_journal_mutation()` melarang role runtime `meseid_app` melakukan `UPDATE` / `DELETE` langsung pada `jurnal_umum` atau `jurnal_baris`.
2. **Guard Cicilan (`007`):** Fungsi `fn_reverse_journal()` menolak pembalikan jurnal jika utang/piutang terkait di `buku_pembantu` sudah memiliki cicilan (`settled_amount > 0`). Program memeriksa syarat ini terlebih dulu (*fail-closed*).
3. **Transaksi Atomik Koreksi:** Jika belum ada cicilan (`settled_amount = 0`), dalam 1 transaksi database backend memanggil:
   - `fn_reverse_journal(owner_id, old_journal_id, reason)` -> membuat jurnal pembalik (`kind = 'reversal'`) dan menandai `buku_pembantu` lama `'voided'`.
   - `fn_post_journal(owner_id, new_header, new_lines)` -> membuat jurnal koreksi nominal baru + `buku_pembantu` baru, serta meng-update `fixed_assets.purchase_journal_id` & `acquisition_cost`.
4. **Proyeksi & Ripple Sync:** Template `01` mencatat jurnal pembalik & koreksi di `Data_Jurnal`; Template `02` memperbarui `Buku_Utang`, `Utang_Piutang`, & `Buku_Aset_Tetap`; Template `03` & `04` masuk antrean *debounced refresh* (3–5 detik).

---

## Kasus 3: Versi Dokumen Bulanan, Auto-Refresh vs Snapshot, & Disambiguasi Dua Barang Identik

### A. Membedakan "Dokumen Bulan Baru" vs "Revisi Versi (`v1 -> v2 -> v3`)"
* **Workspace Sheets `01`–`04`:** Hanya 1 set per tahun buku (bukan dibuat file baru tiap bulan); perbandingan bulanan terjadi di tab komparatif `03`.
* **Arsip Ekspor `05` (`documents` & `document_versions` di [013_documents_scheduling.sql](../../db/migrations/013_documents_scheduling.sql)):**
  - *Laporan Oktober 2026* = **Dokumen A (`version_no = 1`)**.
  - *Laporan November 2026* = **Dokumen B tersendiri (`version_no = 1`)**, bukan `v2` yang menimpa Oktober, sehingga riwayat tiap bulan tetap utuh.
  - **`v2` / `v3` hanya lahir** ketika dokumen periode yang **sama** direvisi/diekspor ulang (misal setelah *Laporan Oktober v1* cetak, ada koreksi utang Oktober lalu diekspor lagi menjadi *Laporan Oktober v2*).

### B. Apakah Laporan Keuangan (`03`) Berubah Otomatis Saat `02` Berubah?
* **Google Sheets `03 - Laporan Keuangan` *(Live Workspace)*:** **Berubah otomatis (*Event-Driven + Debounced 3–5 detik*).** Mutasi pada DB (`02`) memicu antrean *Dirty Matrix* di bawah Redis Lock per `owner_id`, menghitung ulang fungsi SQL laporan (`039`–`040`), dan memperbarui file `03` & `04` secara otomatis.
* **Arsip PDF / XLSX yang Sudah Dicetak (`05` / `documents`):** **Bersifat statis (*Immutable Audit Snapshot*).** File arsip yang sudah terbit tidak diubah diam-diam; sistem cukup menandainya berstatus *perlu ekspor ulang* (`outdated`) bila periode tsb tersentuh mutasi baru agar versi baru (`v2`) dibuat terpisah.

### C. Membedakan Dua Barang Identik (Nama & Harga Sama, Tanggal Berbeda, Tanpa Kode dari User)
Misal Owner membeli 2 *Mesin Kopi* seharga Rp 5 juta pada 10 Nov (sudah lunas) dan 18 Nov (belum lunas), lalu mengetik *"Edit utang mesin kopi"* tanpa kode:
1. **Identitas DB Unik Mutlak:** Trigger `trg_set_jurnal_umum_number()` memberi `journal_number` berbeda (`JU-202611-0008` vs `JU-202611-0021`), `buku_pembantu` memberi `id` UUID berbeda dengan `status` (`paid` vs `unpaid`) & `settled_amount` masing-masing, dan `fixed_assets` memberi `asset_code` internal (`AST-001` vs `AST-002`).
2. **Anchor Tak Terlihat di Google Sheets:** Walaupun kolom kode disembunyikan secara visual, setiap baris di `02` membawa **`DeveloperMetadata`** tersembunyi (`meseid_entity_id = <UUID>`) yang dipetakan di `finance_sheet_row_map`.
3. **Protokol Disambiguasi AI (*Dilarang Menebak*):** Jika `finance_search_entries` mengembalikan kandidat ganda/ambigu, AI & backend **wajib** menahan mutasi dan menampilkan daftar bernomor memuat **tanggal, referensi, nominal, dan status** (*1. 10 Nov - Lunas*, *2. 18 Nov - Belum Lunas*). Pilihan nomor/tanggal user lalu dikunci ke UUID entri tunggal di `pending_actions`.

---

## Kasus 4: Menanggulangi Perubahan/Kerusakan Template, Metadata, Struktur Tabel, & Folder oleh Owner

Karena `drive.file` berjalan pada Drive milik Owner, sistem menggabungkan **3 Lapisan Pertahanan** berbasis PostgreSQL sebagai sumber kebenaran:

1. **Lapisan 1 — Pencegahan (*Preventive*):**
   - Pasang `AddProtectedRangeRequest` (`warningOnly: true`) di baris `1–5` (judul & header), kolom rumus (`Saldo`, `Penyusutan`, `Nilai Buku`, `Selisih`), serta tab laporan `03` & rumus pajak `04`. Pop-up peringatan muncul saat salah klik tanpa menyandera akses baca/tulis darurat Owner.
   - Tracking memakai **`fileId` Drive** dan **`sheetId` numerik tab**, bukan nama file/folder atau nama tab — sehingga *rename* atau pemindahan folder di Drive tidak memutus koneksi.
2. **Lapisan 2 — Deteksi Sebelum Menulis (*Pre-Flight Fingerprint & Fail-Closed*):**
   - Cek status file (`404` / `trashed`) -> hentikan write (*fail-closed*), DB aman, tampilkan opsi pulihkan.
   - **Dynamic Column Mapping (Row 5):** Sync Engine selalu membaca Row 5 saat runtime sebelum menulis (tidak pernah hardcode huruf kolom). Jika kolom bergeser, penulisan otomatis mengikuti; jika kolom wajib hilang/ter-merge, tulis ke Sheets **dibatalkan** (`schema_corrupted`) agar data tidak nyasar ke kolom salah.
   - **Metadata Recovery:** Jika `DeveloperMetadata` terhapus manual, backend mencocokkan kolom kunci (`JU-*` / `AST-*` / tanggal+nominal) untuk menanam ulang metadata.
   - **Checksum Guard (`row_checksum`):** Jika isi sel berubah manual di Sheets di luar aplikasi, Sync Engine menahan timpaan dan meminta keputusan rekonsiliasi Owner.
3. **Lapisan 3 — Pemulihan (*Self-Healing Rebuild* via `UC-03 Resync`):**
   - **Rusak 1 Tab/Struktur:** Tab rusak di-rename menjadi `_backup_rusak_YYYYMMDD` (catatan manual Owner tidak hilang), lalu tab bersih dibuat ulang dari master blueprint + data riil PostgreSQL + rumus + proteksi + `DeveloperMetadata`.
   - **File/Folder Hilang Total:** Generate ulang file bersih `01`–`05` dari PostgreSQL (`004`–`040`) dan perbarui `finance_sheet_bindings` & `finance_sheet_row_map`.
   - **Konflik Edit Manual:** Tawarkan opsi eksplisit: timpa Sheets agar patuh DB, atau catat jurnal koreksi resmi di DB agar selaras dengan angka Sheets.
