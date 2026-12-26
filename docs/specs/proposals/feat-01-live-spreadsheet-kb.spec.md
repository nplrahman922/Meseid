# Spesifikasi Fitur 1: Live Spreadsheet Knowledge Base (Google Sheets → KB)

> **Dokumen:** `docs/specs/proposals/feat-01-live-spreadsheet-kb.spec.md`  
> **Target Domain Induk:** Domain 04 — Knowledge Base (`docs/specs/domains/04-knowledge-base-unanswered.spec.md`)  
> **Cakupan Requirement:** `FR-06.6` s/d `FR-06.12` (Live Spreadsheet Sync, Column Allowlist, Privacy Guard, Lazy Refresh)  
> **Status:** Siap Review & Implementasi  
> **Aktor:** `ACT-02` (Owner Free), `ACT-03` (Owner Pro), `ACT-04` (Pelanggan Umum), `ACT-05` (Anggota Grup)

---

## 1. Ringkasan Fitur & Tujuan Bisnis

Fitur ini memungkinkan pemilik usaha (**Owner**) menautkan **Google Sheets** langsung ke dalam modul **Knowledge Base (KB)** Meseid sehingga AI dapat menjawab pertanyaan pelanggan maupun Owner berdasarkan **data operasional yang valid dan terbaru** (misalnya ketersediaan mentor per kota & software, stok produk harian, jadwal dokter/layanan, daftar kamar kosong, atau pricelist dinamis) tanpa harus menyalin ulang teks KB secara manual setiap kali data berubah.

Dirancang **100% generik untuk semua UMKM di Meseid** dengan perlindungan privasi kolom (*Column Allowlist*), pemisahan visibilitas Publik vs Internal, serta penyegaran data yang cepat dan hemat token.

---

## 2. Aturan Bisnis Mutlak (*Invariants*)

1. **Isolasi Multi-Tenant RLS Mutlak (`owner_id`):**
   - Tabel baru `kb_sheet_sources` wajib memiliki RLS (`meseid_owner_ctx`, `meseid_system_ctx`) serta trigger immutability `owner_id` (`trigger_prevent_owner_id_change`) sebagaimana tabel `knowledge_base`.
2. **Pemisahan Visibilitas Publik vs Internal:**
   - Sumber Spreadsheet dengan `is_internal = true` **dilarang keras** dimuat atau disuntikkan ke prompt persona `admin` (Pelanggan Umum / Grup Admin). Pemfilteran `is_internal = false` wajib dilakukan di level query SQL sebelum konteks disusun.
3. **Keamanan Kolom (*Column Allowlist* — Anti-Kebocoran Data Sensitif):**
   - Hanya kolom yang secara eksplisit dipilih Owner pada `selected_columns` yang boleh masuk ke `snapshot_rows` maupun teks konteks AI.
   - Kolom yang tidak dicentang (contoh: `No_WA_Mentor`, `Nama_Mentor`, `HPP_Internal`) **tidak disimpan di snapshot teks prompt** dan tidak pernah dikirim ke LLM.
4. **Kepatuhan Transaksi Database (Non-Blocking Network I/O):**
   - Seluruh permintaan HTTP ke Google Drive API, Google Sheets API, maupun ekspor CSV publik **wajib dieksekusi di luar blok transaksi PostgreSQL** (`withOwnerContext` / `withSystemContext`) untuk mencegah *idle-in-transaction*.
5. **Proteksi SSRF & Validasi URL Ketat:**
   - Untuk mode tautan publik (`source_mode = 'public_url'`), sistem hanya mengizinkan domain resmi `docs.google.com/spreadsheets/d/<spreadsheetId>` dan mengekstrak `spreadsheetId` tervalidasi (`^[a-zA-Z0-9_-]{20,120}$`) sebelum menyusun URL ekspor internal. Redirect ke host/IP internal wajib ditolak.
6. **Anti-Stampede & Graceful Stale Fallback (*Fail-Closed*):**
   - Penyegaran otomatis saat chat masuk (*lazy refresh*) wajib dilindungi kunci singkat per sumber (*in-memory / Redis singleflight lock*) agar lonjakan chat bersamaan tidak memicu panggilan Google API berulang.
   - Jika penyegaran gagal (timeout/error jaringan/token dicabut), pipeline chat tetap berjalan aman menggunakan snapshot valid terakhir (jika ada) dan mencatat `sync_status = 'error'` + `last_sync_error` untuk ditampilkan di Dashboard Owner.
7. **Batas Aman Token, Multi-Tab & Kuota Paket:**
   - Baris kosong dan baris placeholder template diabaikan otomatis saat parsing.
   - Maksimal **1.000 baris aktif** per sumber Sheet yang diindeks ke snapshot DB (dengan batas karakter aman per sel) agar mendukung katalog UMKM/retail menengah, sementara penyuntikan ke prompt AI tetap dibatasi maksimal **40–50 baris paling relevan** melalui pra-filter relevansi otomatis di backend ketika baris > 50 (tetap aman untuk model AI *free-tier*).
   - Satu file Google Sheets yang sama diperbolehkan ditautkan lebih dari sekali (mis. tab berbeda dalam satu file, atau tab yang sama dengan tampilan `Publik` vs `Internal` dan pilihan kolom berbeda).
   - Batas jumlah sumber Live Sheet aktif per tenant: **Free = maksimal 2 sumber**, **Pro = maksimal 10 sumber** *(dapat disesuaikan melalui konfigurasi konstanta)*.
   - **Batas Penggunaan (*Out of Scope*):** KB Publik tidak ditujukan untuk data privat spesifik per pelanggan (mis. tabel nama & nomor HP pelanggan dalam status pesanan) atau agregasi analitik lintas ribuan baris (> 1.000 baris).
8. **Standar Kode & UI (`AGENTS.md`):**
   - Backend mengikuti pola **1 berkas = 1 fungsi operasi** (`actions/`, `controllers/`, `helpers/`) dengan batas keras **< 400 baris per file**.
   - UI Svelte (`apps/web`) wajib menggunakan **inline SVG** (`stroke-width="2"`) pada seluruh tombol aksi dan status; dilarang memakai emoji/simbol teks mentah.

---

## 3. Jalur Koneksi Google Sheets (3 Opsi Saling Melengkapi)

Karena OAuth Google di Meseid menggunakan scope minimal `drive.file` (tanpa scope sensitif `spreadsheets.readonly`), fitur ini mendukung **3 jalur koneksi**:

| Jalur | Mode (`source_mode`) | Cocok Untuk | Mekanisme Teknis |
| :--- | :---: | :--- | :--- |
| **1. Pilih dari Google Drive (Google Picker)** | `google_drive` | Sheet privat yang **sudah dimiliki** Owner di Google Drive | Frontend memuat Google Picker SDK (`gapi` / `google.picker`) dengan access token milik Owner (scope `drive.file`). Memilih file di Picker otomatis memberi izin baca ke file tersebut saja. |
| **2. Buat Sheet Baru di Drive Meseid** | `google_drive` | Owner ingin buat baru atau unggah template CSV awal ke Google Drive | Backend membuat Google Spreadsheet baru di folder `Drive Saya / Meseid / <Nama Usaha>` (opsional langsung mengisi header & baris dari file CSV yang diunggah), lalu langsung mengikatnya ke KB. |
| **3. Tautan Share Read-Only (URL)** | `public_url` | Akses cepat tanpa perlu koneksi OAuth Drive (atau saat `GOOGLE_PICKER_API_KEY` belum diset) | Owner menempel URL Google Sheet yang diset *"Siapa saja dengan link (Pelihat)"*. Backend mengekstrak `spreadsheetId` & `gid` lalu mengambil CSV via endpoint resmi Google Sheets export/gviz. UI wajib menampilkan peringatan privasi agar tidak menaruh data rahasia pada link publik. |

> **Catatan Infrastruktur Google Picker:** Saat ini backend Meseid belum memiliki UI Google Picker SDK maupun variabel `GOOGLE_PICKER_API_KEY` / `GOOGLE_APP_ID`. Implementasi fitur ini menambahkan helper Google Picker yang *reusable* di `apps/web/src/lib/google-picker.ts` (yang nantinya juga bisa dipakai ulang pada modul Dokumen) serta konfigurasi opsional `GOOGLE_PICKER_API_KEY` & `GOOGLE_APP_ID` di `.env.example` (jika belum dikonfigurasi, UI menyembunyikan tombol Picker dengan rapi dan tetap menyediakan Jalur 2 & Jalur 3).

---

## 4. Kebutuhan Fungsional (`FR-06.6` – `FR-06.12`) — Format EARS

| ID | Pernyataan Kebutuhan (EARS) | Prioritas |
| :--- | :--- | :---: |
| `FR-06.6` | `WHEN` Owner memeriksa pratinjau sumber Spreadsheet (`POST /api/owner/kb/sheets/inspect`) menggunakan `spreadsheetId` (via Google Drive / Picker) atau URL Google Sheets publik, `THE SYSTEM SHALL` memvalidasi akses di luar transaksi DB dan mengembalikan judul dokumen, daftar tab (`sheetNames`), header kolom baris pertama, serta maksimal 5 baris pratinjau. | `P0` |
| `FR-06.7` | `WHEN` Owner membuat atau memperbarui sumber Live Spreadsheet KB (`POST /api/owner/kb/sheets`, `PUT /api/owner/kb/sheets/:id`) dengan memilih `selected_columns`, `is_internal`, `sync_ttl_seconds`, dan `ai_instructions`, `THE SYSTEM SHALL` menyaring data hanya pada kolom yang diizinkan, membuang baris kosong/placeholder, menyimpan snapshot terstruktur di bawah isolasi RLS tenant, dan menolak penyimpanan apabila melampaui batas kuota paket. | `P0` |
| `FR-06.8` | `WHEN` Owner memilih membuat Spreadsheet baru di Google Drive (`POST /api/owner/kb/sheets/create-in-drive`) dengan atau tanpa data CSV awal, `THE SYSTEM SHALL` membuat file Google Sheets di folder Drive Meseid milik Owner (menggunakan scope `drive.file`) dan mengembalikan `spreadsheetId` serta `webViewLink` siap diikat ke KB. | `P1` |
| `FR-06.9` | `WHEN` Owner menekan sinkronisasi manual (`POST /api/owner/kb/sheets/:id/sync`), `THE SYSTEM SHALL` menarik ulang data terbaru dari Google Sheets di luar transaksi DB, memperbarui `snapshot_rows`, `snapshot_text`, `row_count`, `last_synced_at`, dan `sync_status = 'synced'`. | `P0` |
| `FR-06.10` | `WHILE` bot memproses pesan masuk (`ContextLoader`), `THE SYSTEM SHALL` memuat seluruh sumber Live Spreadsheet aktif sesuai visibilitas persona (`is_internal = false` mutlak untuk Pelanggan), menyegarkan otomatis sumber yang usianya melampaui `sync_ttl_seconds` di luar transaksi DB dengan *singleflight lock*, serta menyuntikkan data ringkas beserta cap waktu pembaruan dan `ai_instructions` ke konteks AI. | `P0` |
| `FR-06.11` | `IF` sumber Live Spreadsheet memiliki jumlah baris aktif melebihi ambang batas konteks penuh (> 50 baris), `THEN THE SYSTEM SHALL` melakukan pra-penyaringan baris paling relevan terhadap pesan terbaru dan konteks percakapan singkat sehingga prompt tetap ringkas dan akurat pada model AI *free-tier*. | `P1` |
| `FR-06.12` | `IF` sinkronisasi Google Sheets gagal akibat token dicabut, file dihapus/di Trash, akses publik dicabut, atau timeout jaringan, `THEN THE SYSTEM SHALL` mencatat `sync_status = 'error'` beserta pesan ramah pada `last_sync_error`, mempertahankan snapshot terakhir yang valid agar percakapan chat tidak gagal total, dan tidak membocorkan detail stack trace internal. | `P1` |

---

## 5. Desain Database PostgreSQL

Tabel baru ditambahkan di `apps/api/src/db/schema/02_tables/01_tenancy.sql` (dan dilindungi RLS pada `06_security/` serta trigger immutability `owner_id` pada `05_triggers/all_triggers.sql`):

```sql
CREATE TABLE IF NOT EXISTS kb_sheet_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  category text NOT NULL DEFAULT 'Data Langsung',
  title text NOT NULL,
  source_mode text NOT NULL CHECK (source_mode IN ('google_drive', 'public_url')),
  spreadsheet_id text NOT NULL,
  spreadsheet_url text,
  sheet_name text NOT NULL,
  sheet_gid text,
  header_row_index integer NOT NULL DEFAULT 1 CHECK (header_row_index >= 1 AND header_row_index <= 20),
  available_columns jsonb NOT NULL DEFAULT '[]'::jsonb,
  selected_columns jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_internal boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  ai_instructions text,
  sync_ttl_seconds integer NOT NULL DEFAULT 180 CHECK (sync_ttl_seconds >= 60 AND sync_ttl_seconds <= 86400),
  row_count integer NOT NULL DEFAULT 0,
  snapshot_rows jsonb NOT NULL DEFAULT '[]'::jsonb,
  snapshot_text text NOT NULL DEFAULT '',
  sync_status text NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending', 'synced', 'error')),
  last_synced_at timestamptz,
  last_sync_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kb_sheet_sources_owner_active
  ON kb_sheet_sources (owner_id, is_active, is_internal, created_at ASC);
```

### Keamanan RLS & Trigger
- `ALTER TABLE kb_sheet_sources ENABLE ROW LEVEL SECURITY;`
- `ALTER TABLE kb_sheet_sources FORCE ROW LEVEL SECURITY;`
- Policy `kb_sheet_sources_owner_policy` untuk `meseid_owner_ctx` (`owner_id = app_current_owner_id()`).
- Policy `kb_sheet_sources_system_policy` untuk `meseid_system_ctx` (`USING (true) WITH CHECK (true)`).
- Trigger `trigger_prevent_owner_id_change` pada `BEFORE UPDATE`.
- `GRANT SELECT, INSERT, UPDATE, DELETE ON kb_sheet_sources TO meseid_owner_ctx, meseid_system_ctx;`

---

## 6. Kontrak Antarmuka API (`apps/api`)

Prefix endpoint: `/api/owner/kb/sheets` (dilindungi middleware autentikasi Owner):

| Method & Path | Fungsi | Ringkasan Payload / Respons |
| :--- | :--- | :--- |
| `GET /api/owner/kb/sheets` | Daftar Live Sheet milik Owner | Mengembalikan array sumber Sheet (tanpa `snapshot_rows` mentah yang berat, cukup metadata, `selected_columns`, `row_count`, `sync_status`, `last_synced_at`, `last_sync_error`, dan `preview_lines`) + info kuota `{ used, limit }`. |
| `GET /api/owner/kb/sheets/picker-config` | Konfigurasi & token Google Picker | Mengembalikan `{ pickerEnabled, hasDriveScope, apiKey, appId, accessToken }` (fail-closed jika belum connect Drive atau env Picker belum diset). |
| `POST /api/owner/kb/sheets/inspect` | Pratinjau Spreadsheet sebelum simpan | Body: `{ sourceMode, spreadsheetUrlOrId, sheetName?, headerRowIndex? }`. Return: `{ spreadsheetId, spreadsheetTitle, spreadsheetUrl, sheets: [{ title, gid }], activeSheetName, headers: string[], previewRows: Record<string, string>[], totalValidRows }`. |
| `POST /api/owner/kb/sheets/create-in-drive` | Buat Sheet baru di Drive Meseid | Body: `{ title, sheetName?, headers?: string[], initialRows?: string[][] }`. Return: `{ spreadsheetId, title, webViewLink, sheetName }`. |
| `POST /api/owner/kb/sheets` | Simpan & sync awal Live Sheet | Body: `{ title, category, sourceMode, spreadsheetUrlOrId, sheetName, sheetGid?, headerRowIndex?, selectedColumns: string[], isInternal?, isActive?, aiInstructions?, syncTtlSeconds? }`. Return: record tersimpan + hasil sync pertama. |
| `PUT /api/owner/kb/sheets/:id` | Ubah pengaturan Live Sheet | Body parsial (`title`, `category`, `sheetName`, `selectedColumns`, `isInternal`, `isActive`, `aiInstructions`, `syncTtlSeconds`). Memicu re-sync jika `sheetName` / `selectedColumns` / `headerRowIndex` berubah. |
| `POST /api/owner/kb/sheets/:id/sync` | Sinkronisasi manual sekarang | Menarik data terbaru di luar transaksi DB dan mengembalikan record terbaru (`row_count`, `last_synced_at`, `sync_status`, `preview_lines`). |
| `DELETE /api/owner/kb/sheets/:id` | Putuskan tautan Live Sheet | Menghapus record dari Meseid (file asli di Google Drive **tidak** dihapus). |

---

## 7. Arsitektur Integrasi Pipeline Chat (`apps/api/src/modules/chat/pipeline/`)

### A. Alur Eksekusi di `ContextLoader`
1. Di dalam `withOwnerContext`, baca daftar `kb_sheet_sources` milik `owner_id` yang `is_active = true` dan `(${isOwner ? true : is_internal = false})`.
2. **Di luar transaksi DB**, periksa apakah ada sumber yang kedaluwarsa (`!last_synced_at || now - last_synced_at >= sync_ttl_seconds * 1000`):
   - Jalankan helper `refreshStaleKbSheets(staleSources)` secara paralel dengan batas timeout ketat (`4.000 ms` per sumber) dan *singleflight lock* per `source.id`.
   - Jika refresh sukses, simpan snapshot baru ke DB dalam transaksi singkat terpisah.
   - Jika refresh gagal/timeout, pakai `snapshot_rows` / `snapshot_text` terakhir yang sudah tersimpan dan update status error secara *best-effort*.
3. Susun blok konteks KB dari setiap sumber menggunakan `formatKbSheetContextForPrompt(...)`:
   - Jika `snapshot_rows.length <= 50`: format seluruh baris ringkas.
   - Jika `snapshot_rows.length > 50`: jalankan **keyword/token scorer ringan** berdasarkan `userMessage` + `recentUserContext` untuk memilih hingga 40 baris paling relevan + informasi jumlah total baris agar AI tahu ada baris lain jika pengguna menyebut kata kunci berbeda.

### B. Format Suntikan Prompt ke AI
```text
[DATA LANGSUNG SPREADSHEET: "Ketersediaan Mentor Akademi Arsitek" | Kategori: DATA LANGSUNG | Diperbarui: 22 Des 2026, 22:15 WIB | Total: 12 baris]
Aturan Baca Data: Jika Status_Ketersediaan = FULL atau ON_REQUEST atau kota pelanggan tidak tercantum, jangan menolak mentah; tawarkan kelas Online atau software alternatif yang READY.
Data Valid Saat Ini:
1. Domisili_Kota: Semarang | Area_Jangkauan_Offline: Semarang (Tembalang / Banyumanik / Pusat) | Bisa_Online: Ya | Daftar_Software_Dikuasai: AutoCAD, SketchUp, Enscape, AI for Architecture | Level_Penguasaan: Basic, Pro, Mentorship | Status_Ketersediaan: READY
2. Domisili_Kota: Yogyakarta | Area_Jangkauan_Offline: Yogyakarta / Sleman | Bisa_Online: Ya | Daftar_Software_Dikuasai: AutoCAD, Revit, ArchiCAD, D5 Render | Level_Penguasaan: Basic, Pro | Status_Ketersediaan: READY
3. Domisili_Kota: Online Only | Daftar_Software_Dikuasai: Tekla Structures | Level_Penguasaan: Basic / Pro | Status_Ketersediaan: ON_REQUEST
```

### C. Sanitasi Keamanan Prompt
- Setiap nilai sel dari Spreadsheet dibersihkan dari karakter kontrol berlebih, batas panjang per sel (maks. 300 karakter), dan escaping pola delimiter sistem agar tidak dapat dipakai sebagai *indirect prompt injection* dari dalam sel spreadsheet.

---

## 8. Rencana Struktur File Modular (`AGENTS.md` SRP Compliance)

### Backend (`apps/api`)
- **Adapter Google Sheets Read/CSV:**
  - `apps/api/src/adapters/google-workspace/public-sheet-csv.client.ts` — Validasi URL anti-SSRF, fetch CSV publik, dan parser RFC-4180 CSV.
- **Sub-modul KB Sheets (`apps/api/src/modules/owner/kb/sheets/`):**
  - `kb-sheet.types.ts` — Interface & tipe data.
  - `helpers/spreadsheet-url.parser.ts` — Ekstrak `spreadsheetId` & `gid` aman.
  - `helpers/sheet-rows.sanitizer.ts` — Filter kolom (*Column Allowlist*), buang baris kosong/placeholder, sanitasi sel, & builder `snapshot_text`.
  - `helpers/sheet-fetch.orchestrator.ts` — Fetcher terpadu (`google_drive` via Sheets API v4 + `public_url` via CSV) di luar transaksi DB.
  - `actions/list-kb-sheets.action.ts`
  - `actions/get-kb-sheet-picker-config.action.ts`
  - `actions/inspect-kb-sheet.action.ts`
  - `actions/create-drive-kb-sheet.action.ts`
  - `actions/create-kb-sheet.action.ts`
  - `actions/update-kb-sheet.action.ts`
  - `actions/sync-kb-sheet.action.ts`
  - `actions/delete-kb-sheet.action.ts`
  - `controllers/` — 1 controller tipis per action (`list`, `picker-config`, `inspect`, `create-drive`, `create`, `update`, `sync`, `delete`).
- **Pipeline Chat (`apps/api/src/modules/chat/pipeline/`):**
  - `kb-sheet-context.loader.ts` — Lazy refresh + singleflight lock + formatter & relevance pre-filter untuk `ContextLoader`.

### Frontend (`apps/web`)
- `apps/web/src/lib/google-picker.ts` — Loader dinamis Google Picker API (`gapi` / `google.picker`) yang reusable.
- `apps/web/src/panels/users/knowledge-base/`:
  - Pembaruan `KnowledgeBaseTabs.svelte` (tambah tab **Live Spreadsheet**) & `KnowledgeBaseRoot.svelte`.
  - `knowledge-base-sheets-api.service.ts` — Client HTTP ke `/api/owner/kb/sheets/*`.
  - `components/LiveSheetsCard.svelte` — Daftar sumber Live Sheet + badge status sinkronisasi + tombol ikon SVG (`Sinkronkan`, `Atur`, `Buka di Sheets`, `Hapus`).
  - `components/LiveSheetWizardModal.svelte` — Modal 3 langkah (*Pilih Sumber* → *Pilih Tab, Baris Header `1–20`, & Centang Kolom Aman + Pratinjau* → *Visibilitas, TTL & Aturan Baca AI*).

---

## 9. Transisi Status & Kasus Batas (*Edge Cases*)

- **Transisi `sync_status`:** `pending -> synced` (sync awal berhasil) | `synced -> error` (file dipindah ke Trash / izin dicabut / timeout) | `error -> synced` (Owner perbaiki izin lalu klik Sinkronkan atau lazy-refresh berhasil).
- **Kasus Batas Wajib Ditangani:**
  1. **Baris Placeholder/Template:** Baris seperti `MTR-003, [Isi Nama Mentor 3], , , ,` di mana semua `selected_columns` bernilai kosong/strip (`-`) atau bracket `[...]` kosong → diabaikan agar tidak mengotori konteks AI.
  2. **Header Kosong / Duplikat:** Kolom tanpa header diberi nama aman (`Kolom_N`); header duplikat diberi akhiran angka (`Status (2)`).
  3. **Perubahan Struktur Sheet di Google:** Jika kolom yang sebelumnya dipilih di-rename/dihapus di Google Sheets, kolom yang masih cocok tetap disinkronkan; jika seluruh `selected_columns` hilang, `sync_status` menjadi `error` dengan pesan jelas *"Kolom terpilih tidak ditemukan di tab `<sheet_name>`. Periksa ulang pengaturan kolom."*
  4. **Concurrent Chat Stampede:** 15 pelanggan chat bersamaan saat TTL habis → hanya 1 request HTTP ke Google Sheets yang berjalan; 14 lainnya menunggu promise yang sama (atau memakai snapshot jika melewati timeout 4 detik).
  5. **Penghapusan Sumber:** Menghapus sumber di Meseid hanya menghapus baris di `kb_sheet_sources`, tidak menyentuh file Google Sheets asli di Drive Owner.

---

## 10. Rencana Verifikasi

- **Whitebox Unit Tests (`apps/api`):**
  - `kb_sheet_sanitizer_and_allowlist.unit.test.ts`: Verifikasi *Column Allowlist* (kolom privat seperti `No_WA_Mentor` 100% terbuang), filter baris kosong/placeholder, sanitasi prompt injection, dan relevance pre-filter (> 50 baris).
  - `kb_sheet_url_ssrf_and_csv.unit.test.ts`: Validasi URL Google Sheets, penolakan host non-Google / IP internal, dan parser CSV RFC-4180 (koma dalam tanda kutip, newline).
  - `kb_sheet_context_loader.unit.test.ts`: Isolasi `is_internal = false` untuk pelanggan, lazy refresh saat TTL habis, singleflight anti-stampede, dan graceful fallback saat Google API error.
- **Whitebox Integration Tests (`apps/api`):**
  - `kb_sheets_rls_and_crud.integration.test.ts`: Isolasi tenant RLS (Owner A tidak bisa lihat/sync/hapus Sheet Owner B), kuota paket Free vs Pro, dan CRUD end-to-end.
- **UI Tests (`apps/web`):**
  - Pembaruan `knowledge-base.ui.test.ts` untuk tab **Live Spreadsheet**, wizard pemilihan kolom, dan badge status sinkronisasi.
- **Sinkronisasi Dokumen Resmi (saat implementasi selesai):**
  - Merge `FR-06.6`–`FR-06.12` ke `docs/specs/domains/04-knowledge-base-unanswered.spec.md`, daftarkan di `docs/specs/traceability-matrix.md` & `docs/srs/SRS-meseid.md`, serta tambah skenario Blackbox `BB-06.x`, lalu verifikasi `spec_sync.unit.test.ts` tetap hijau.
