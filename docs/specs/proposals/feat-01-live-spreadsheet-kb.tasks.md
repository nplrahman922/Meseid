# Daftar Tugas Implementasi — Fitur 1: Live Spreadsheet Knowledge Base

> **Dokumen Tugas:** `docs/specs/proposals/feat-01-live-spreadsheet-kb.tasks.md`  
> **Mengacu pada Spesifikasi:** `docs/specs/proposals/feat-01-live-spreadsheet-kb.spec.md`  
> **Aturan Kode:** Patuh 100% pada `AGENTS.md` (1 Berkas = 1 Fungsi Operasi, maks. 400 baris/file, Multi-Tenant RLS, Non-Blocking DB Tx, Inline SVG tanpa emoji di UI).

---

## Ringkasan Tahapan

| Tahap | Fokus | Estimasi File | Gate Verifikasi |
| :---: | :--- | :---: | :--- |
| **1** | Database PostgreSQL, RLS, Triggers & Env Config | 5 file | Schema migrate & RLS check |
| **2** | Adapter Google Sheets / Public CSV & Sanitizer Helpers | 5 file | Unit test parser, SSRF, allowlist |
| **3** | Backend CRUD & Sync API (`/api/owner/kb/sheets/*`) | ~18 file tipis | Integration test CRUD & RLS |
| **4** | Integrasi Chat Pipeline, Simulasi Persona & Ekspor UU PDP | 4 file | Unit test context loader & fallback |
| **5** | Frontend Google Picker SDK & UI Panel Knowledge Base | 6 file | UI test & Svelte typecheck |
| **6** | Suite Pengujian Lengkap (Unit + Integration + UI) | 5 file test | Semua test hijau |
| **7** | Sinkronisasi Spec Domain 04, RTM, SRS & `spec_sync` | 4 file docs | `spec_sync.unit.test.ts` hijau |

---

- [x] **T1.1** — `01_tenancy.sql` (`kb_sheet_sources`)
- [x] **T1.2** — `all_triggers.sql` (`util_apply_tenant_defaults`)
- [x] **T1.3** — `01_tenancy_and_finance_rls.sql` (RLS & Grants)
- [x] **T1.4** — `env.ts` & `.env.example` (`GOOGLE_PICKER_API_KEY`, `GOOGLE_APP_ID`)
- [x] **T2.1–T2.5** — Adapter CSV publik RFC-4180, URL anti-SSRF, Column Allowlist sanitizer (1.000 baris + relevance pre-filter), orchestrator non-blocking DB, & types
- [x] **T3.1–T3.9** — 8 pasang Action + Controller + `kbSheetsRoutes` terpasang di `owner.ts` sebelum `/kb/:id`
- [x] **T4.1–T4.4** — `KbSheetContextLoader` (lazy-refresh + singleflight + stale fallback), `ContextLoader`, `ChatService`, `simulatePersonaChat`, & UU PDP Export
- [x] **T5.1–T5.6** — `google-picker.ts`, tab **Live Spreadsheet**, `LiveSheetsCard`, & Wizard 3 langkah (`Step1`/`Step2`/`Step3`/`Modal`) dengan inline SVG tanpa emoji & semua file < 400 baris
- [x] **T6.1–T6.4** — 4 suite unit test backend (`kb_sheet_sanitizer_and_allowlist`, `kb_sheet_url_ssrf_and_csv`, `kb_sheets_actions_and_quota`, `kb_sheet_context_loader`) + UI test Vitest
- [x] **T7.1–T7.3** — Sinkronisasi Domain 04 (`FR-06.6`–`FR-06.12`), `traceability-matrix.md`, `SRS-meseid.md`, & verifikasi `spec_sync.unit.test.ts`

> Seluruh 31 tugas pada rincian di bawah telah selesai diimplementasikan dan terverifikasi.

## Tahap 1 — Skema Database, RLS & Konfigurasi Environment

- [ ] **T1.1 — Definisi Tabel `kb_sheet_sources`**
  - File: `apps/api/src/db/schema/02_tables/01_tenancy.sql`
  - Tambah tabel `kb_sheet_sources` (kolom: `id`, `owner_id`, `category`, `title`, `source_mode`, `spreadsheet_id`, `spreadsheet_url`, `sheet_name`, `sheet_gid`, `header_row_index`, `available_columns`, `selected_columns`, `is_internal`, `is_active`, `ai_instructions`, `sync_ttl_seconds`, `row_count`, `snapshot_rows`, `snapshot_text`, `sync_status`, `last_synced_at`, `last_sync_error`, `created_at`, `updated_at`) + index `idx_kb_sheet_sources_owner_active`.
- [ ] **T1.2 — Daftarkan Tenant Defaults & Triggers**
  - File: `apps/api/src/db/schema/05_triggers/all_triggers.sql`
  - Tambahkan `'kb_sheet_sources'::regclass` ke daftar `util_apply_tenant_defaults(t)` agar otomatis mendapat trigger `updated_at`, proteksi `owner_id` immutable, index `owner_id`, dan `FORCE ROW LEVEL SECURITY`.
- [ ] **T1.3 — Daftarkan Kebijakan RLS & Grants**
  - File: `apps/api/src/db/schema/06_security/01_tenancy_and_finance_rls.sql`
  - Tambahkan `'kb_sheet_sources'::regclass` ke `util_create_owner_policy(t)`.
  - Tambah policy `system_ctx_kb_sheet_sources` (`FOR ALL TO meseid_system_ctx USING (true) WITH CHECK (true)`) agar lazy-refresh chat pipeline bisa membaca & memperbarui snapshot.
  - Tambah `GRANT SELECT, INSERT, UPDATE, DELETE ON kb_sheet_sources TO meseid_owner_ctx, meseid_system_ctx`.
- [ ] **T1.4 — Variabel Env Opsional untuk Google Picker**
  - File: `apps/api/src/config/env.ts` & `.env.example`
  - Tambah variabel opsional `GOOGLE_PICKER_API_KEY` dan `GOOGLE_APP_ID` (default string kosong — tidak memblokir startup bila belum diisi; Picker aktif otomatis saat keduanya tersedia).

---

## Tahap 2 — Adapter CSV Publik, Validasi URL & Helper Sanitasi

- [ ] **T2.1 — Parser URL Google Sheets & Proteksi SSRF**
  - File baru: `apps/api/src/modules/owner/kb/sheets/helpers/spreadsheet-url.parser.ts`
  - Parse `spreadsheetId` dan optional `gid` dari URL `docs.google.com/spreadsheets/d/<id>/...` maupun ID mentah.
  - Tolak keras URL non-Google / IP privat / karakter ilegal (`^[a-zA-Z0-9_-]{20,120}$`).
- [ ] **T2.2 — Client Fetch CSV Google Sheets Publik (RFC-4180)**
  - File baru: `apps/api/src/adapters/google-workspace/public-sheet-csv.client.ts`
  - Ambil CSV dari endpoint resmi `https://docs.google.com/spreadsheets/d/<id>/gviz/tq?tqx=out:csv` (dengan parameter `sheet=` atau `gid=`), validasi *Content-Type* (deteksi halaman login HTML Google saat sheet ternyata privat → error ramah), timeout aman (8 detik), batas ukuran body (2 MB), dan parser CSV RFC-4180 (mendukung koma & newline di dalam tanda kutip).
  - Export dari `apps/api/src/adapters/google-workspace/index.ts`.
- [ ] **T2.3 — Sanitizer Baris, Column Allowlist & Builder Snapshot**
  - File baru: `apps/api/src/modules/owner/kb/sheets/helpers/sheet-rows.sanitizer.ts`
  - Normalisasi header (kolom kosong → `Kolom_N`, duplikat → `Nama (2)`).
  - Terapkan **Column Allowlist** (`selectedColumns`): buang total seluruh kolom lain sebelum menyusun `snapshotRows` dan `snapshotText`.
  - Buang baris kosong dan baris placeholder template (semua kolom terpilih kosong, hanya `-`, atau pola `[Isi ...]`).
  - Batas aman: maks. **1.000 baris aktif** di snapshot DB (mendukung katalog UMKM/retail menengah), maks. 300 karakter per sel, bersihkan karakter kontrol & potensi *prompt injection delimiter*.
  - Fungsi `filterRelevantSheetRows(rows, queryText, maxRows = 40)` untuk pra-filter kata kunci saat baris > 50 agar konteks prompt tetap ringkas dan akurat.
- [ ] **T2.4 — Orchestrator Fetch Google Sheets (Non-Blocking DB)**
  - File baru: `apps/api/src/modules/owner/kb/sheets/helpers/sheet-fetch.orchestrator.ts`
  - Mode `google_drive`: panggil `getSpreadsheetMetadata` + `getSheetValues` menggunakan access token milik Owner (di luar transaksi DB).
  - Mode `public_url`: panggil `fetchPublicGoogleSheetCsv` (di luar transaksi DB).
  - Kembalikan hasil seragam `{ spreadsheetTitle, availableSheets, activeSheetName, headers, rawRows }`.
- [ ] **T2.5 — Tipe Data Sub-Modul KB Sheets**
  - File baru: `apps/api/src/modules/owner/kb/sheets/kb-sheet.types.ts`
  - Definisi tipe record DB, DTO request/response, konstanta kuota (`FREE_MAX_LIVE_SHEETS = 2`, `PRO_MAX_LIVE_SHEETS = 10`, `DEFAULT_SYNC_TTL_SECONDS = 180`).

---

## Tahap 3 — Backend API Sub-Modul `/api/owner/kb/sheets/*` (1 File = 1 Operasi)

- [ ] **T3.1 — Action & Controller: List Live Sheets (`GET /api/owner/kb/sheets`)**
  - `actions/list-kb-sheets.action.ts` & `controllers/list-kb-sheets.controller.ts`
  - Mengembalikan daftar sumber Sheet milik Owner (metadata + status sync + 3 baris preview) + info kuota `{ used, limit, tier }`.
- [ ] **T3.2 — Action & Controller: Google Picker Config (`GET /api/owner/kb/sheets/picker-config`)**
  - `actions/get-kb-sheet-picker-config.action.ts` & `controllers/get-kb-sheet-picker-config.controller.ts`
  - Ambil & refresh token `drive.file` bila terhubung, kembalikan `{ pickerEnabled, hasDriveScope, apiKey, appId, accessToken }` secara fail-closed (tidak melempar 500 jika belum connect Drive; cukup `hasDriveScope: false`).
- [ ] **T3.3 — Action & Controller: Inspect / Pratinjau Sheet (`POST /api/owner/kb/sheets/inspect`)**
  - `actions/inspect-kb-sheet.action.ts` & `controllers/inspect-kb-sheet.controller.ts`
  - Resolve auth (bila `google_drive`), fetch di luar transaksi DB, kembalikan `spreadsheetId`, `spreadsheetTitle`, `sheets`, `headers`, `previewRows` (maks. 5), dan `totalValidRows`.
- [ ] **T3.4 — Action & Controller: Buat Sheet Baru di Drive (`POST /api/owner/kb/sheets/create-in-drive`)**
  - `actions/create-drive-kb-sheet.action.ts` & `controllers/create-drive-kb-sheet.controller.ts`
  - Pastikan folder `Meseid / <business_name>` tersedia (`ensureDriveFolder`), buat Google Spreadsheet baru + isi header & baris awal opsional (mis. dari upload CSV), kembalikan `spreadsheetId`, `title`, `webViewLink`, `sheetName`.
- [ ] **T3.5 — Action & Controller: Create & Initial Sync (`POST /api/owner/kb/sheets`)**
  - `actions/create-kb-sheet.action.ts` & `controllers/create-kb-sheet.controller.ts`
  - Cek kuota paket (`getOwnerSubscriptionTierAction`), lakukan fetch & sanitasi di luar transaksi DB, lalu simpan record + snapshot awal ke `kb_sheet_sources` dalam `withOwnerContext`. Publish event realtime domain `kb`.
- [ ] **T3.6 — Action & Controller: Update Konfigurasi (`PUT /api/owner/kb/sheets/:id`)**
  - `actions/update-kb-sheet.action.ts` & `controllers/update-kb-sheet.controller.ts`
  - Validasi kepemilikan tenant; bila `sheetName`, `headerRowIndex`, atau `selectedColumns` berubah, lakukan re-sync otomatis di luar transaksi DB sebelum menyimpan perubahan.
- [ ] **T3.7 — Action & Controller: Manual Sync (`POST /api/owner/kb/sheets/:id/sync`)**
  - `actions/sync-kb-sheet.action.ts` & `controllers/sync-kb-sheet.controller.ts`
  - Fetch ulang data terbaru di luar transaksi DB; update `snapshot_rows`, `snapshot_text`, `row_count`, `last_synced_at`, `sync_status` (`synced` atau `error` + `last_sync_error` ramah pengguna).
- [ ] **T3.8 — Action & Controller: Delete Tautan (`DELETE /api/owner/kb/sheets/:id`)**
  - `actions/delete-kb-sheet.action.ts` & `controllers/delete-kb-sheet.controller.ts`
  - Hapus record `kb_sheet_sources` saja (tidak menghapus file asli di Google Drive).
- [ ] **T3.9 — Wiring Routes & Validasi Schema Elysia**
  - File baru: `apps/api/src/modules/owner/kb/sheets/kb-sheets.routes.ts` dan pendaftaran di `apps/api/src/routes/owner.ts` **sebelum** route `/kb/:id` agar path `/kb/sheets/*` tidak tertangkap sebagai parameter `:id`.

---

## Tahap 4 — Integrasi Pipeline Chat, Simulasi Persona & Ekspor UU PDP

- [ ] **T4.1 — Loader Konteks Live Sheet dengan Lazy-Refresh & Singleflight Lock**
  - File baru: `apps/api/src/modules/chat/pipeline/kb-sheet-context.loader.ts`
  - Terima daftar sumber aktif yang sudah difilter SQL (`is_active = true` dan `is_internal = false` untuk pelanggan).
  - Untuk sumber yang stale (`now - last_synced_at >= sync_ttl_seconds * 1000`), jalankan refresh paralel dengan *singleflight Map lock* per `source.id` dan timeout ketat `4.000 ms` di luar transaksi DB; simpan snapshot terbaru via transaksi singkat terpisah, atau *graceful fallback* ke snapshot terakhir jika gagal.
  - Format teks konteks lengkap dengan cap waktu pembaruan zona waktu Owner, `ai_instructions`, dan *relevance pre-filter* bila `row_count > 50`.
- [ ] **T4.2 — Hubungkan ke `ContextLoader` & `ChatService`**
  - File: `apps/api/src/modules/chat/pipeline/context-loader.ts` & `apps/api/src/modules/chat/chat.service.ts`
  - Teruskan `userMessage` ke `ContextLoader.loadChatContext(...)`.
  - Query metadata `kb_sheet_sources` di dalam `withOwnerContext` (terfilter `is_internal = false` saat `!isOwner`), lalu jalankan `KbSheetContextLoader.buildPromptBlocks(...)` **setelah** transaksi DB selesai dan gabungkan ke `knowledgeBaseContext`.
- [ ] **T4.3 — Hubungkan ke Simulasi Persona (`simulate-persona.action.ts`)**
  - File: `apps/api/src/modules/owner/personalisasi/actions/simulate-persona.action.ts`
  - Suntikkan juga konteks `kb_sheet_sources` sesuai persona simulasi (`admin` vs `assistant`) agar Owner dapat langsung menguji jawaban Live Spreadsheet di tab **Persona Bot → Simulasi**.
- [ ] **T4.4 — Sertakan di Ekspor Data UU PDP**
  - File: `apps/api/src/modules/owner/profile/actions/export-account-data.action.ts`
  - Tambahkan ekspor daftar `kb_sheet_sources` ke berkas ZIP arsip data Owner.

---

## Tahap 5 — Frontend Google Picker & Panel UI Knowledge Base (`apps/web`)

- [ ] **T5.1 — Reusable Google Picker SDK Loader**
  - File baru: `apps/web/src/lib/google-picker.ts`
  - Muat script `https://apis.google.com/js/api.js` secara *lazy* saat tombol diklik, buka `google.picker.PickerBuilder` dengan `DocsView(ViewId.SPREADSHEETS)`, dan kembalikan `{ id, name, url }` terpilih.
- [ ] **T5.2 — Service API & Tipe Frontend Live Sheets**
  - File baru: `apps/web/src/panels/users/knowledge-base/knowledge-base-sheets-api.service.ts`
  - Perbarui `apps/web/src/panels/users/knowledge-base/knowledge-base.types.ts` (tambah tipe `KnowledgeBaseTab = 'entries' | 'sheets' | 'unanswered'` & tipe `KbSheetSource`).
- [ ] **T5.3 — Tambah Tab "Live Spreadsheet" di Knowledge Base**
  - File: `apps/web/src/panels/users/knowledge-base/components/KnowledgeBaseTabs.svelte` & `KnowledgeBaseRoot.svelte`
  - Tampilkan tab **`Live Spreadsheet`** lengkap dengan badge jumlah sumber aktif, inline SVG tabel, dan tombol tambah sumber.
- [ ] **T5.4 — Komponen Daftar Kartu Live Sheets (`LiveSheetsCard.svelte`)**
  - File baru: `apps/web/src/panels/users/knowledge-base/components/LiveSheetsCard.svelte`
  - Tampilkan kartu tiap sumber Sheet: Judul, Kategori, badge `Publik` / `Internal`, badge status (`Tersinkronisasi` / `Error` / `Nonaktif`), jumlah baris valid, waktu sinkronisasi terakhir, daftar chip kolom terpilih, serta tombol ikon SVG (*Sinkronkan Sekarang*, *Atur*, *Buka di Google Sheets*, *Hapus*).
- [ ] **T5.5 — Modal Wizard 3 Langkah (`LiveSheetWizardModal.svelte`)**
  - File baru: `apps/web/src/panels/users/knowledge-base/components/LiveSheetWizardModal.svelte`
  - **Langkah 1 (Pilih Sumber):** 3 pilihan bersih — *Pilih dari Google Drive (Picker)* (tampil jika `pickerEnabled` + `hasDriveScope`, atau tombol hubungkan Drive), *Buat Sheet Baru di Drive* (bisa unggah CSV awal opsional), atau *Tempel Tautan Sheet Read-Only* (dengan catatan privasi).
  - **Langkah 2 (Tab, Baris Header & Keamanan Kolom):** Pilih tab Sheet, input **Baris Judul Kolom (`header_row_index`, default 1, rentang 1–20)** untuk tabel yang memiliki kop/catatan di baris atas (otomatis muat ulang pratinjau saat diubah), tampilkan **checkbox pilihan kolom** (dilengkapi tombol Pilih Semua / Hapus Semua + indikator keamanan), serta tabel pratinjau langsung hanya menampilkan kolom yang dicentang.
  - **Langkah 3 (Pengaturan AI & Simpan):** Judul (dengan placeholder generik lintas bisnis), Kategori, Visibilitas (`Publik` vs `Internal`), Interval Kesegaran (`sync_ttl_seconds`), dan kotak **Aturan Interpretasi Data untuk AI** (opsional, dengan contoh generik lintas industri).
- [ ] **T5.6 — Verifikasi Standar UI (`AGENTS.md`)**
  - Pastikan 0 emoji/simbol teks mentah (`↗`, `✓`, `✕`), seluruh tombol aksi & tautan eksternal memakai inline SVG `stroke-width="2"`, dan setiap file Svelte < 400 baris.

---

## Tahap 6 — Pengujian Otomatis (Unit, Integration & UI)

- [ ] **T6.1 — Unit Test Sanitizer, Column Allowlist & Relevance Filter**
  - File baru: `apps/api/tests/unit/owner/kb_sheet_sanitizer_and_allowlist.unit.test.ts`
  - Uji data nyata mirip `Template_Database_Mentor_Akademi_Arsitek.csv`: pastikan `No_WA_Mentor` & `Nama_Mentor` 100% absen saat tidak dicentang, baris placeholder `MTR-003..005` terbuang, dan pra-filter > 50 baris mengambil baris kota/software yang tepat.
- [ ] **T6.2 — Unit Test URL Parser, Anti-SSRF & CSV Parser**
  - File baru: `apps/api/tests/unit/owner/kb_sheet_url_ssrf_and_csv.unit.test.ts`
  - Uji penolakan host non-Google / `127.0.0.1` / `169.254.169.254`, deteksi HTML login page saat sheet privat, serta CSV dengan koma & tanda kutip.
- [ ] **T6.3 — Unit Test Context Loader (Isolation, Lazy Refresh, Singleflight, Fallback)**
  - File baru: `apps/api/tests/unit/chat/kb_sheet_context_loader.unit.test.ts`
  - Uji isolasi `is_internal = false` untuk pelanggan, *lazy refresh* saat TTL habis, *singleflight lock* saat 5 request serentak, dan *graceful fallback* ke snapshot lama saat Google API gagal/timeout.
- [ ] **T6.4 — Integration Test RLS & CRUD + UI Test**
  - File baru: `apps/api/tests/integration/owner/kb_sheets_rls_and_crud.integration.test.ts`
  - Perbarui: `apps/web/src/panels/users/knowledge-base/knowledge-base.ui.test.ts`

---

## Tahap 7 — Sinkronisasi Dokumentasi Resmi & Verifikasi Akhir

- [ ] **T7.1 — Merge Requirement ke Domain 04 Spec**
  - Perbarui `docs/specs/domains/04-knowledge-base-unanswered.spec.md` dengan `FR-06.6` s/d `FR-06.12`, kontrak endpoint `/api/owner/kb/sheets/*`, tabel `kb_sheet_sources`, dan pemetaan test.
- [ ] **T7.2 — Perbarui RTM, SRS & Pemetaan Blackbox**
  - Perbarui `docs/specs/traceability-matrix.md`, `docs/srs/SRS-meseid.md`, dan `docs/test/pemetaan-blackbox-testing.md` (tambah `BB-06.6` s/d `BB-06.8` bila diperlukan, serta sesuaikan assertion jumlah BB pada `spec_sync.unit.test.ts` jika jumlah skenario bertambah).
- [ ] **T7.3 — Verifikasi Akhir Menyeluruh**
  - Jalankan seluruh unit test (`spec_sync`, KB sheets, chat pipeline), typecheck `apps/api` & `apps/web`, serta audit panjang berkas (< 400 baris) dan kepatuhan SVG tanpa emoji.
