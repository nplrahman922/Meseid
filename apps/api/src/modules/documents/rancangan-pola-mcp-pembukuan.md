# Rancangan Pola MCP Pembukuan, CRUD Terlacak, & Ekspor Filter Tanggal (Meseid)

Dokumen ini merupakan cetak biru logika **MCP-Style Finance Architecture** (*Markdown Skill + Deterministic Tool Contract*) untuk 4 folder template **Google Sheets (SAK EMKM)**, meliputi: aturan **Akses Tunggal Owner & Paket Pro**, operasi **CRUD penuh**, mekanisme **pelacakan sel/baris tabel**, **kalkulasi ulang rumus terdampak (*ripple recalculation*)**, serta **ekspor filter Tanggal A s.d. B** ke **Excel/PDF di satu tempat**.

---

## 1. Syarat Mutlak Akses: Mode Asisten + Owner Tunggal + Akun Pro

Fitur MCP Pembukuan, CRUD Google Sheets, scan struk pembukuan, & ekspor laporan **hanya aktif** apabila **ketiga syarat berikut terpenuhi sekaligus (*AND Logic / Fail-Closed*)**:

1. **Sedang Berada dalam Mode Asisten (`persona === "assistant"`):**
   - Mengikuti resolusi persona di `ChatService` (`access.effectivePersona || access.groupPersona || determinePersona`).
   - Pada **Mode Admin Toko (`persona === "admin"`)**, skill & tool pembukuan **tidak pernah dimuat** dan **tidak bisa dipanggil** (termasuk saat Owner mengetes percakapan toko).
   - Untuk Dashboard Web Owner yang terautentikasi (`owner.id`), ekuivalen dengan sesi manajemen internal Owner.
2. **Hanya 1 Pemilik Dokumen Tunggal (`access.isVerifiedOwner === true`):**
   - Sekalipun suatu grup diaktifkan memakai `persona_mode = "assistant"`, anggota grup non-owner maupun pelanggan (`isVerifiedOwner === false`) **tetap ditolak (*fail-closed*)** dan konteks skill `.md` pembukuan **tidak disuntikkan** (`anti-leak-guard.md`). Ini selaras dengan guard `chat.service.ts` (`isOwner = isGroup ? Boolean(access.isVerifiedOwner && persona === "assistant") : Boolean(access.isVerifiedOwner && persona === "assistant")`).
   - **1 Tenant = 1 Set Binding Dokumen:** Satu `owner_id` terikat tunggal pada tabel pemetaan (`finance_sheet_bindings`) yang menyimpan `sheet_01_id`..`sheet_04_id` per tahun buku serta `export_folder_id`. Tidak ada sharing lintas tenant.
3. **Eksklusif Akun Paket Pro (`tier === "pro"`):**
   - Sebelum skill pembukuan disuntikkan atau tool CRUD dieksekusi, backend memanggil `getOwnerSubscriptionTierAction(tx, ownerId)` (`subscriptions` JOIN `plans` di `010_billing_plans.sql`).
   - Jika tier bukan `'pro'` atau status langganan tidak aktif (`active`/`trialing`), permintaan ditolak secara eksplisit (*fail-closed*) dengan arahan upgrade ke paket **Pro** (sekaligus memastikan eksekutor memakai preset model Pro `tool_calls` yang mendukung OCR/audio).

---

## 2. Pemetaan 4 Template Acuan & Folder Ekspor Terpusat

| No | Folder & Template Acuan | ID Template Acuan | Isi Tab (`Row 5 = Header`) | Hak Mutasi MCP & Sifat Data |
| :-: | :--- | :--- | :--- | :--- |
| **01** | **Kas & Transaksi Harian** | `1Bc09W4LRa0js0HhrKI8bmilwf4egfOdVLdk9HjUi5Fc` | `Buku_Kas`, `Data_Jurnal`, `Manajemen_Bukti` | **CRUD Transaksi & Scan:** Sumber mutasi harian, arus kas (`is_cash = true`), & audit bukti OCR. |
| **02** | **Utang, Piutang & Aset** | `1uK2tM7GvzUO564d5dDb0aI-CJxRC3piVv3QrfR8OITA` | `Buku_Utang`, `Buku_Piutang`, `Utang_Piutang`, `Buku_Aset_Tetap` | **CRUD Subledger & Aset:** Tagihan kredit, cicilan/lunas, aging, & penyusutan aset tetap. |
| **03** | **Laporan Keuangan** | `1IsIrF_P163uKt6YVreCOCyO0qS8jLwyloQSjwtz6s5s` | `Buku_Besar`, `Neraca_Saldo`, `Matriks_Mingguan`, `Pendapatan_Bulanan`, `Bulanan_Komparatif`, `Tahunan_12_Bulan`, `Analisis_DER` | **Read-Only + Auto-Refresh:** Hasil agregasi fungsi SQL (`fn_*`) & Named Ranges (`LABA_BERSIH_OKT`, `TOTAL_ASET_OKT`, `RASIO_DER_OKT`, `LABA_BERSIH_FY26`). |
| **04** | **Pajak & Helper SPT** | `1YuSW1tQZ4fHngOpV8L-x56eoDcRZLY3gZqNBd5X9ZWo` | `Helper_SPT_Tahunan` | **Snapshot + Edit NTPN Saja:** Angka omzet/harta dari `fn_spt_annual_summary`; mutasi hanya di `Status Setor / Catatan NTPN`. |
| **05** | **Arsip Ekspor Laporan** | *Folder Arsip Tenant* | File `.pdf` & `.xlsx` hasil filter `Tanggal A s.d. B` | **Pusat Arsip Tunggal:** Terdaftar di `documents` + `document_versions` (`kind = 'laporan'`). |

---

## 3. Alur Pola MCP (*Dynamic Skill + Deterministic Tool Contract*)

1. **Dynamic Skill Injection:** File skill Markdown (`apps/api/src/modules/finance/skills/skill-01..04.md`) **hanya dimuat** ke prompt ketika **3 kunci terpenuhi (`persona === "assistant"` + `isVerifiedOwner === true` + `tier === "pro"`)** dan pesan terindikasi membahas pembukuan/scan struk/laporan.
2. **PostgreSQL sebagai *Single Source of Truth*:** LLM memanggil kontrak tool terstruktur (`finance_create_*`, `finance_search_entries`, `finance_update_entry`, `finance_delete_or_reverse`, `finance_query_report`, `finance_export_period_report`). LLM **dilarang** menyebut koordinat cell langsung (seperti `G9`). Backend memvalidasi & menyimpan ke PostgreSQL (`004`–`040`), lalu Sync Engine memproyeksikan perubahan ke Google Sheets.

---

## 4. Logika per Template & Penanganan Hasil Scan (OCR / Chat)

1. **Transaksi Harian (`Data_Jurnal`) vs Kas Harian (`Buku_Kas`):**
   - **Semua** transaksi (tunai, transfer, maupun kredit/bon) masuk ke `Data_Jurnal` (`Debit == Kredit`) dengan `No. Jurnal` (`JU-YYYYMM-XXXX`), `Kanal`, `Sumber` (`text`/`ocr`/`manual`), dan `Jenis` (`normal`/`reversal`).
   - Baris **hanya masuk `Buku_Kas`** apabila menyentuh akun ber-flag **`is_cash = true`** (`1101 Kas Utama`, `1102 Bank`). Belanja kredit masuk ke `Data_Jurnal` + Template 02 (`Buku_Utang`), tanpa mengotori `Buku_Kas`.
2. **Laporan & Audit Hasil Scan (`Manajemen_Bukti`):**
   - Scan struk/nota/bukti transfer via chat diekstrak oleh Vision/OCR (`nominal_ocr`, tanggal, merchant), file gambar/PDF bukti diarsipkan, lalu dicatat di `transaction_evidences` & disinkronkan ke tab **`Manajemen_Bukti`**.
   - Jika terdapat **selisih** (`Nominal Jurnal != Nominal Struk OCR`) atau tingkat keyakinan rendah, transaksi masuk **`pending_actions`** untuk disetujui Owner terlebih dulu dan ditandai `mismatch_review` bila perlu pengecekan Owner di Sheet.

---

## 5. Cara Melacak Sel & Baris untuk CRUD Penuh (*Row & Cell Identity Tracking*)

Mengapa tidak cukup hanya menghafal nomor baris (`Row 8`)? Karena nomor baris di Google Sheets bisa bergeser saat ada transaksi sisipan tanggal mundur (*backdated*), penghapusan baris, atau pengurutan di sheet. Solusi pelacakan menggunakan **3 Lapisan Presisi**:

1. **Lapisan 1 — Tabel Indeks Baris (`finance_sheet_row_map` di PostgreSQL):**
   Menyimpan peta hubungan 1-ke-N antara entitas database dengan baris Google Sheets:
   - `owner_id`, `entity_type` (`journal_line` | `cash_entry` | `evidence` | `payable` | `receivable` | `asset`), `entity_id` (UUID baris di DB), `journal_id` (UUID transaksi induk)
   - `ref_code` (kunci terbaca manusia: `JU-202610-0042` / `AST-001`), `spreadsheet_id`, `sheet_name`
   - `last_known_row` (misal `9`), `row_checksum` (SHA-256 isi sel baris untuk deteksi edit manual).
2. **Lapisan 2 — Google Sheets `DeveloperMetadata` (Anchor Tak Terlihat):**
   Saat menulis baris baru ke Google Sheets via `spreadsheets.batchUpdate`, backend menempelkan **`DeveloperMetadata`** pada dimensi baris (`dimensionRange: { sheetId, dimension: 'ROWS', startIndex, endIndex }`) dengan `metadataKey = "meseid_entity_id"` dan `metadataValue = "<entity_id>"`.
   - **Keunggulan:** Jika ada baris disisipkan atau dihapus di atasnya, **Google Sheets otomatis menggeser lokasi `DeveloperMetadata`** mengikuti baris aslinya, sementara tampilan tabel tetap bersih tanpa kolom UUID tambahan.
3. **Lapisan 3 — Alur Eksekusi CRUD dari Bahasa Natural Owner:**
   - **CREATE:** Validasi skema -> `pending_actions` (jika OCR ragu/nominal besar) -> Insert PostgreSQL -> sisipkan baris tepat di atas baris Total via `InsertDimensionRequest` + tulis sel input & rumus baris + pasang `DeveloperMetadata` + simpan ke `finance_sheet_row_map`.
   - **READ / SEARCH:** Tool `finance_search_entries(tx_date, query, amount)` mencari di PostgreSQL dan menampilkan kandidat bernomor jika lebih dari 1 baris cocok agar tidak salah target.
   - **UPDATE (Edit Nominal/Tanggal/Deskripsi/Akun):**
     1. Resolusi target `journal_id` -> backend mengambil seluruh entri turunan di `finance_sheet_row_map` (misal baris di `Data_Jurnal`, baris terkait di `Buku_Kas`, dan baris di `Manajemen_Bukti`).
     2. Backend memanggil `spreadsheets.developerMetadata.search` berdasarkan `meseid_entity_id` (fallback: scan kolom `No. Jurnal`/`No. Ref` di sheet & cek `last_known_row`) untuk mendapatkan **indeks baris riil saat ini**.
     3. Backend membandingkan `row_checksum` (jika Owner sempat edit manual di Sheets, beri konfirmasi *conflict warning*), lalu memperbarui database dalam transaksi atomik dan mem-patch sel terpetakan (misal `Data_Jurnal!K12:L12` dan `Buku_Kas!G9`) memakai `ValueInputOption: USER_ENTERED`.
   - **DELETE (Hapus vs Jurnal Pembalik):**
     - **Opsi Default Akuntansi (Direkomendasikan untuk periode berjalan/tertutup):** Membuat **Jurnal Pembalik (`kind = 'reversal'`)** sehingga jejak audit utuh.
     - **Opsi Hapus Fisik Baris (`Delete` untuk koreksi cepat owner):** Menghapus entri di Postgres sesuai aturan hak hapus, lalu menjalankan `DeleteDimensionRequest` pada baris terpetakan **disertai perbaikan rantai rumus baris setelahnya** (lihat Bagian 6).

---

## 6. Mekanisme Penanganan Rumus Terdampak (*Formula Ripple & Cascading Sync*)

Ketika 1 baris transaksi diedit nominalnya atau dihapus, ada **2 jenis dampak rumus** yang ditangani secara otomatis:

### A. Dampak Rumus di Dalam Tab yang Sama (*Intra-Tab Formula Chain*)
Contoh kasus: Owner mengubah `Kas Masuk` pada `Buku_Kas` baris 9 dari `Rp 920.000` menjadi `Rp 850.000`, atau menghapus baris 8.
1. **Saat Edit Nilai (Update):**
   - Backend hanya menimpa **kolom input** (`Kas Masuk` / `Debit` / `Kredit` / `Nominal Jurnal`).
   - Kolom rumus di baris itu & di bawahnya — seperti `Saldo Gabungan` (`=I8+G9-H9` s.d. baris akhir), `Selisih` di `Manajemen_Bukti` (`=F6-H6`), `Akum. Penyusutan` di `Buku_Aset_Tetap`, dan baris Total footer (`=SUM(...)`) — **otomatis terhitung ulang oleh Google Sheets** tanpa perlu ditulis ulang satu per satu.
2. **Saat Sisip atau Hapus Baris (Create / Delete) — Pencegahan `#REF!`:**
   - **Risiko `#REF!`:** Pada rumus saldo berjalan `=I7+G8-H8` (baris 8 mengacu baris 7), menghapus fisik baris 7 membuat baris 8 menjadi `=#REF!+G7-H7`.
   - **Mekanisme Solusi di `batchUpdate` Atomik:**
     - Setiap operasi `DeleteDimension` pada baris `R` **wajib disertai 1 operasi `UpdateCells`** pada baris tepat di bawahnya (`R` baru, yang dulunya `R+1`) untuk mengarahkan ulang referensi saldo berjalan ke `R-1` (`=I<R-1>+G<R>-H<R>`), serta menyesuaikan rentang `=SUM(...)` pada baris Total footer.
     - Alternatif terbaik untuk tab log transaksi (`Buku_Kas`, `Buku_Besar`, `Buku_Utang`, `Buku_Piutang`): meletakkan **baris Total/Saldo Ringkasan di atas tabel (Baris 4)** dengan rentang terbuka `=SUM(G6:G)` sehingga sisip/hapus baris di bawah **tidak pernah memutus rentang `SUM`**.
     - *Self-Healing Fallback:* Jika tanggal transaksi diubah sehingga urutannya berpindah (*backdated reorder*), Sync Engine me-rebuild rentang tanggal yang terpengaruh berurutan langsung dari View `buku_kas`/`buku_besar` PostgreSQL.

### B. Dampak Lintas Tab & Lintas Spreadsheet (*Ripple Dependency Graph: 01 -> 02 -> 03 -> 04*)
Karena Template 01–04 terpisah sebagai 4 file Google Sheets (tanpa `IMPORTRANGE` yang lambat & rawan error), setiap mutasi CRUD di DB memicu **Antrean Kalkulasi Dampak (*Dirty Matrix*)** di bawah **Redis Distributed Lock per `owner_id`**:

1. **Mutasi di `Data_Jurnal` (Template 01):**
   - Menyentuh akun `is_cash = true` → **patch baris `Buku_Kas` (Template 01)**.
   - Ada bukti/nominal berubah → **patch baris `Manajemen_Bukti` (Template 01)** agar `Selisih = Nominal Jurnal - Nominal Struk OCR` ikut berubah.
   - Menyentuh `buku_pembantu` / `fixed_assets` → **patch/re-render tab terkait di Template 02** (`Buku_Utang`, `Buku_Piutang`, `Utang_Piutang`, `Buku_Aset_Tetap`).
   - Memengaruhi periode tanggal `tx_date` → menandai **Template 03 (`Laporan Keuangan`)** dan **Template 04 (`Helper_SPT_Tahunan`)** berstatus *dirty*.
2. **Eksekusi Refresh Terjadwal / Debounced (Template 03 & 04):**
   - Jika Owner mengedit 3 transaksi berturut-turut dalam 10 detik, Template 01/02 di-patch instan, sedangkan re-render Template 03 (`Buku_Besar`, `Neraca_Saldo`, `Matriks_Mingguan`, `Pendapatan_Bulanan`, `Bulanan_Komparatif`, `Tahunan_12_Bulan` → di mana `Analisis_DER` ikut berubah otomatis lewat rumusnya sendiri) & Template 04 (`Helper_SPT_Tahunan`) **di-debounce 3–5 detik** dan dihitung ulang 1 kali dari fungsi SQL PostgreSQL (`fn_trial_balance`, `fn_income_statement`, `fn_balance_sheet`, `fn_spt_annual_summary`). Hemat kuota API dan bebas inkonsistensi.

---

## 7. Kelayakan & Arsitektur Ekspor Filter `Tanggal A` ke `Tanggal B` → Excel / PDF di Satu Tempat

**100% Memungkinkan** karena seluruh query akuntansi di `008`, `039`, `040` sudah berparameter tanggal (`p_from` → `p_to`):
- `buku_kas` & `buku_besar` (`WHERE tx_date BETWEEN p_from AND p_to` + saldo awal `< p_from`),
- `fn_trial_balance(p_owner_id, p_from, p_to)`, `fn_income_statement(p_owner_id, p_from, p_to)`,
- `fn_balance_sheet(p_owner_id, p_to)`, `fn_financial_ratios(p_owner_id, p_from, p_to)`, `fn_monthly_revenue_breakdown(p_owner_id, p_from, p_to)`.

| Rentang `B - A` | Mode Layout | Isi Paket Excel (`.xlsx` via `exceljs`) & PDF Monokrom (`pdfmake`/`pdf-lib`) |
| :--- | :--- | :--- |
| `0 hari` (`A == B`) | **`daily`** | Ringkasan Kas Awal/Akhir Hari + Rincian Jurnal & Audit Bukti tanggal tsb (A4 Portrait). |
| `1–13 hari` | **`weekly` / `custom`** | Matriks harian (`A` s.d. `B`) + Daftar Mutasi `Data_Jurnal` & `Buku_Kas`. |
| `14–45 hari` | **`monthly`** | Laba Rugi & Neraca Komparatif + `Pendapatan_Bulanan` + `Neraca_Saldo` + `Analisis_DER`. |
| `> 45 hari` | **`annual` / `multi_month`** | Matriks Bulanan (A4 Landscape PDF) + Neraca per Tanggal `B` + `Utang_Piutang` + `Buku_Aset_Tetap`. |

### Satu Tempat Penyimpanan Terpusat:
1. **Folder Khusus Google Drive:** `Meseid / <Nama Usaha> / 05 - Arsip Ekspor Laporan/` dengan nama file `<Scope>_<YYYY-MM-DD>_sd_<YYYY-MM-DD>.(pdf|xlsx)`.
2. **Satu Pusat Dokumen di Database & Dashboard:** Disimpan ke tabel `documents` + `document_versions` (`kind = 'laporan'`, `drive_file_id`, `checksum`) dan cache disk terisolasi per `owner_id`, sehingga Owner dapat mengambil ulang seluruh laporan berfilter tanggal dari **1 tempat di Dashboard (`/dokumen` & `/keuangan`)**, **1 folder Google Drive**, maupun **chat WhatsApp/Telegram**.

---

## 8. Katalog Kontrak Tool MCP & Pemecahan Modul (`AGENTS.md`)

| Nama Tool MCP (`Assistant Mode + Owner + Pro`) | Operasi CRUD | Penjelasan & Pengaman |
| :--- | :---: | :--- |
| `finance_record_transaction` | **Create** | Posting jurnal seimbang + proyeksi `Buku_Kas`/`Manajemen_Bukti`; pakai `pending_actions` bila OCR selisih/ragu. |
| `finance_search_entries` | **Read** | Cari entri berdasar tanggal/nominal/kata kunci; kembalikan kandidat bernomor bila > 1 hasil. |
| `finance_update_entry` | **Update** | Edit terkonfirmasi -> update DB -> lacak baris via `DeveloperMetadata` & `finance_sheet_row_map` -> patch sel & picu Ripple Sync. |
| `finance_delete_or_reverse` | **Delete / Void** | Default membuat `reversal` (audit aman); hapus fisik wajib patch rumus baris `R+1` agar bebas `#REF!`. |
| `finance_query_report` | **Read** | Query SQL/Named Ranges (`Template 03` & `04`) khusus Owner terverifikasi. |
| `finance_export_period_report` | **Create Archive** | Filter `Tanggal A..B` -> render `.xlsx` / `.pdf` -> simpan di `05 - Arsip Ekspor Laporan/` & `documents`. |

Struktur kode implementasi nanti di `apps/api/src/modules/finance/` mematuhi **1 Berkas = 1 Operasi (`< 400` baris, RLS `withOwnerContext`)** dengan subdirektori `skills/`, `actions/`, `tracking/`, `sync/`, dan `renderers/`.
