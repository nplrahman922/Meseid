# Roadmap & Panduan Implementasi Bertahap MCP Dokumen & Pembukuan (Meseid)

Dokumen ini menjadi **panduan eksekusi resmi per fase** untuk membangun modul **MCP Dokumen, Pembukuan SAK EMKM, & Ekspor Laporan**. Setiap fase dirancang agar **independen, aman di-deploy tanpa merusak fitur aktif, memiliki batas file `< 400` baris sesuai [AGENTS.md](../../../../AGENTS.md)**, serta wajib melewati **gerbang pengujian & review** sebelum lanjut ke fase berikutnya.

Dokumen referensi pasangan:
- Arsitektur & Kontrak API/MCP: [rancangan-arsitektur-mcp-dokumen-dan-oauth.md](./rancangan-arsitektur-mcp-dokumen-dan-oauth.md)
- Studi Kasus & Pemulihan: [panduan-kasus-tepi-dan-pemulihan-mcp.md](./panduan-kasus-tepi-dan-pemulihan-mcp.md)
- Matriks Pengujian (`60 Test Case`): [matriks-test-case-mcp-dokumen.md](./matriks-test-case-mcp-dokumen.md)

---

## Ringkasan Peta Fase & Checkpoint Review

| Fase | Fokus Utama | Deliverable Inti | Test Case Wajib Lulus |
| :---: | :--- | :--- | :--- |
| **Fase 0** | Fondasi DB & OAuth Inkremental | Migrasi `042` + Fix `include_granted_scopes=true` & *Never Downgrade Scopes* | `TC-MCP-01..07` |
| **Fase 1** | Adapter Google Workspace & Init Template | Adapter Drive/Sheets + Blueprint 4 Template + 4 API `/workspace/*` | `TC-MCP-15..19`, `TC-MCP-43` |
| **Fase 2** | Inti CRUD Keuangan, Subledger, & Aset | 13 API `/keuangan/*` + Guard Imutabilitas/Cicilan + Disambiguasi | `TC-MCP-13`, `TC-MCP-20..29`, `TC-MCP-47..48` |
| **Fase 3** | Tracking Sel, Ripple Sync, & Self-Healing | `DeveloperMetadata` + Dynamic Row 5 + Redis Lock + Anti-`#REF!` + Resync | `TC-MCP-18`, `TC-MCP-33..46` |
| **Fase 4** | Ekspor PDF/XLSX (`Tanggal A..B`) & Arsip `05` | Renderer `.pdf` (4 skala) & `.xlsx` (15 tab) + 3 API Arsip + Uji RAM `512m` | `TC-MCP-49..53` |
| **Fase 5** | Integrasi AI MCP (`finance_*`) & 3-Key Gate | Skill `.md` dinamis + 7 Tool MCP (*Pro* & *Free*) + `pending_actions` | `TC-MCP-08..14`, `TC-MCP-30..32`, `TC-MCP-54..57` |
| **Fase 6** | UI Dashboard Web & UAT E2E *(+ Fase 2 Docs)* | UI `GoogleIntegrationCard` (`drive.file`), `/dokumen`, & Dokumen Umum `doc_*` | `TC-MCP-58..60` + UAT WA/TG |

---

## Fase 0 — Fondasi Database & Perbaikan Google OAuth Inkremental
**Tujuan:** Menyiapkan skema mapping dokumen (`042`) dan memastikan penambahan scope `drive.file` tidak akan pernah merusak Login SSO Gmail maupun koneksi Google Calendar eksisting.

### Langkah Pengerjaan
1. Buat migrasi `apps/api/src/db/migrations/042_finance_mcp_bindings_and_row_map.sql`:
   - Tabel `finance_sheet_bindings` (`owner_id`, `fiscal_year`, `drive_root_folder_id`, `sheet_01_id`..`sheet_04_id`, `export_folder_id`, status per sheet, RLS `withOwnerContext`).
   - Tabel `finance_sheet_row_map` (`owner_id`, `entity_type`, `entity_id`, `journal_id`, `ref_code`, `spreadsheet_id`, `sheet_id`, `sheet_name`, `last_known_row`, `row_checksum`, RLS).
   - Kolom penanda revisi pada `documents` (`period_start`, `period_end`, `sync_status` mis. `'current' | 'outdated'`).
2. Perbarui `apps/api/src/adapters/oauth/google.ts`: tambahkan `include_granted_scopes: "true"` di `getAuthorizationUrl`.
3. Perbarui `apps/api/src/modules/auth/auth.controller.ts`: dukung `?features=drive` dan `?features=calendar,drive`, serta gabungkan scope fitur eksisting Owner saat re-auth.
4. Perbarui `apps/api/src/modules/auth/actions/upsert-google-connection.action.ts` + helper baru `verify-drive-scope.helper.ts`: terapkan aturan **Never Downgrade Scopes** untuk melindungi `calendar` dan `drive.file` dari timpaan Login SSO atau *partial consent*.

### Gate Review & Uji Fase 0
- **Verifikasi:** Jalankan migrasi pada `meseid_test` & produksi tanpa memutus sesi Google Calendar aktif; jalankan test suite `TC-MCP-01..07`.
- **Kriteria Lanjut:** Semua 7 tes OAuth lulus, seluruh file < 200 baris, nol regresi di `/api/auth/google`.

---

## Fase 1 — Adapter Google Workspace & Inisialisasi 4 Template (`01`–`05`)
**Tujuan:** Aplikasi mampu membuat folder `Meseid / <Nama Usaha>` (`01`–`05`), men-generate 4 Google Sheets (15 tab bersih, header Row 5, proteksi `warningOnly: true`), dan melakukan binding Google Picker dengan akun Google tiap Owner.

### Langkah Pengerjaan
1. Bangun adapter SRP di `apps/api/src/adapters/google-workspace/` (`drive-folder.client.ts`, `drive-file.client.ts`, `sheets-values.client.ts`, `sheets-batch.client.ts`, `sheets-metadata.helper.ts`, `token-refresh.helper.ts`).
2. Buat *Column Schema & Blueprint Registry* di `apps/api/src/modules/finance/sheets/` (definisi 15 tab dari [rancangan-template-excel-keuangan.md](./rancangan-template-excel-keuangan.md), *Named Ranges*, rumus dasar, & konfigurasi `AddProtectedRangeRequest warningOnly: true`).
3. Bangun 4 API Workspace di `apps/api/src/modules/documents/` (`actions/` & `controllers/` terpisah per operasi):
   - `GET /api/owner/dokumen/workspace/status`
   - `POST /api/owner/dokumen/workspace/init` (idempoten)
   - `PUT /api/owner/dokumen/workspace/bind`
   - *(Stub awal)* `POST /api/owner/dokumen/workspace/resync` (dilengkapi penuh di Fase 3).

### Gate Review & Uji Fase 1
- **Verifikasi:** Jalankan `TC-MCP-15..19` & `TC-MCP-43` (uji mock Google API + optional uji Drive sandbox Owner).
- **Kriteria Lanjut:** Pembuatan ulang `init` tidak menggandakan folder; setiap tab terpasang header Row 5 tanpa *merged cells* dan proteksi `warningOnly`.

---

## Fase 2 — Inti CRUD Keuangan, Subledger, Aset Tetap, & Disambiguasi (`Backend API`)
**Tujuan:** Menyelesaikan seluruh logika akuntansi deterministik di PostgreSQL (13 API `/api/owner/keuangan/*`) sebelum menyentuh sinkronisasi sel Google Sheets.

### Langkah Pengerjaan
1. Pecah modul `apps/api/src/modules/finance/` (1 operasi = 1 action + 1 controller):
   - **Accounts & Journals (5 API):** `GET /accounts`, `GET /journals` (mendukung pencarian & disambiguasi bernomor), `POST /journals` (`fn_post_journal`), `PUT /journals/:id` (**Jalur 2:** cek cicilan + `fn_reverse_journal` + `fn_post_journal`), `DELETE /journals/:id` (`reversal` vs koreksi).
   - **Evidences (1 API):** `PATCH /evidences/:id/verify` (`transaction_evidences`: `matched` / `mismatch` / `verified_by_owner`).
   - **Subledger Utang/Piutang (2 API):** `GET /subledger`, `POST /subledger/settle` (plus update `due_date` **Jalur 1**).
   - **Aset Tetap (2 API):** `GET /assets` (`fn_fixed_assets_schedule`), `POST /assets` (plus update parameter aset **Jalur 1** & validasi `residual_value <= acquisition_cost`).
   - **Laporan & Pajak SPT (3 API):** `GET /reports` (`fn_income_statement`, `fn_balance_sheet`, `fn_trial_balance`, `fn_financial_ratios`), `GET /tax-summary` (`fn_spt_annual_summary`), `PATCH /tax-ntpn`.
2. Buat helper disambiguasi entitas kembar (`finance-disambiguation.helper.ts`) yang mewajibkan pengembalian daftar bernomor ber tanggal & status bila kandidat > 1.

### Gate Review & Uji Fase 2
- **Verifikasi:** Jalankan `TC-MCP-13`, `TC-MCP-20..29`, dan `TC-MCP-47..48` pada DB uji terisolasi `meseid_test` dengan RLS `meseid_app`.
- **Kriteria Lanjut:** Immutability trigger `005` & guard cicilan `007` terhormati 100%, Neraca selalu seimbang (`3900-LABA`), nol kebocoran lintas `owner_id`.

---

## Fase 3 — Sync Engine Google Sheets, Row Tracking, Anti-`#REF!`, & Self-Healing
**Tujuan:** Menghubungkan mutasi PostgreSQL di Fase 2 ke 4 Google Sheets Owner secara real-time/terjadwal dengan jaminan presisi baris, ketahanan geser kolom, dan pemulihan struktur rusak.

### Langkah Pengerjaan
1. Modul Tracking (`apps/api/src/modules/finance/tracking/`):
   - `row-resolver.service.ts` (`DeveloperMetadata` `meseid_entity_id` -> fallback scan kode `JU-*`/`AST-*` -> perbarui `finance_sheet_row_map`).
   - `row-checksum.guard.ts` (deteksi edit manual sel di Sheets -> conflict warning).
   - `dynamic-header-mapper.ts` (baca Row 5 secara dinamis; aktifkan status `schema_corrupted` *fail-closed* bila kolom wajib hilang/ter-merge).
2. Modul Sync & Ripple (`apps/api/src/modules/finance/sync/`):
   - `finance-sync-lock.ts` (Redis Distributed Lock per `owner_id`).
   - `sheet-row-writer.ts` (*Jalur 1* patch sel input saja; sisip baris *backdated*; `DeleteDimension` + `UpdateCells` baris `R+1` anti-`#REF!`).
   - `ripple-dirty-queue.worker.ts` (Template `01`/`02` patch cepat; Template `03`/`04` *debounced* 3–5 detik dari SQL; tandai arsip `documents` `sync_status = 'outdated'`).
   - `workspace-resync.action.ts` (*Non-Destructive Tab Rebuild* dengan `_backup_rusak_YYYYMMDD` serta *Full Recreate* dari PostgreSQL).

### Gate Review & Uji Fase 3
- **Verifikasi:** Jalankan `TC-MCP-18`, `TC-MCP-33..46`.
- **Kriteria Lanjut:** Simulasi sisip *backdated*, hapus baris tengah, geser kolom Row 5, hapus `DeveloperMetadata`, file di-*Trash*, dan 3 edit paralel bebas `#REF!` maupun race condition.

---

## Fase 4 — Ekspor Laporan (`Tanggal A` s.d. `B` -> PDF/Excel) & Pusat Arsip
**Tujuan:** Menyediakan mesin generator `.pdf` (4 skala monokrom legal) dan `.xlsx` (15 tab tanpa merged cells) yang ringan (`< 512m` RAM) dan tersimpan terpusat di Folder `05` & `/dokumen`.

### Langkah Pengerjaan
1. Pasang renderer ringan di `apps/api/src/modules/documents/renderers/` (`pdfmake`/`pdf-lib` + `exceljs`; terlarang Chromium/LibreOffice):
   - `finance-pdf-daily.renderer.ts`, `finance-pdf-weekly.renderer.ts`, `finance-pdf-monthly.renderer.ts`, `finance-pdf-annual.renderer.ts` sesuai [rancangan-template-pdf-keuangan.md](./rancangan-template-pdf-keuangan.md).
   - `finance-xlsx.renderer.ts` sesuai [rancangan-template-excel-keuangan.md](./rancangan-template-excel-keuangan.md).
2. Bangun `apps/api/src/modules/documents/storage/` (disk terisolasi per `owner_id` + adapter upload Drive Folder `05`).
3. Bangun 3 API Arsip: `GET /api/owner/dokumen`, `POST /api/owner/dokumen/export-finance`, `GET /api/owner/dokumen/:id/download` (membedakan dokumen periode berbeda vs versi revisi `v1 -> v2 -> v3` di `document_versions`).

### Gate Review & Uji Fase 4
- **Verifikasi:** Jalankan `TC-MCP-49..53`, termasuk *benchmark* ekspor 2.000 baris jurnal di kontainer Docker berbatas `512m`.
- **Kriteria Lanjut:** PDF monokrom & Excel tervalidasi formatnya, arsip lama `v1` tetap statis saat mutasi baru terjadi (menandai `outdated`, ekspor ulang menghasilkan `v2`), penggunaan memori tetap aman di bawah batas `512m`.

---

## Fase 5 — Integrasi AI MCP (`finance_*`), Dynamic Skills, & 3-Key Auth Gate
**Tujuan:** Mengekspos **7 Tool MCP** ke percakapan Asisten (WhatsApp/Telegram) untuk *Verified Owner Paket Pro*, mendukung OCR struk, disambiguasi, konfirmasi, dan ekspor laporan langsung dari chat.

### Langkah Pengerjaan
1. Tulis Dynamic Markdown Skills di `apps/api/src/modules/finance/skills/` (`skill-01-kas-jurnal.md`..`skill-04-spt-ekspor.md`, plus `skill-injector.ts` yang hanya menyuntikkan skill saat topik pembukuan/dokumen relevan).
2. Bangun `apps/api/src/modules/finance/mcp/` (registry **7 Tool MCP `finance_*`** + *3-Key Guard* `persona === 'assistant' && isVerifiedOwner === true && tier === 'pro'` + dispatcher tunggal kompatibel untuk *Pro `tool_calls`* dan *Free-Tier JSON*).
3. Hubungkan ke `chat.service.ts`, `media-preprocessor.ts` (OCR nota -> `transaction_evidences` + deteksi selisih), `discussion-orchestrator.ts`, dan `reply-finalizer.ts` (`pending_actions` untuk OCR ragu/selisih, pilihan disambiguasi nomor, & konfirmasi hapus/rekonsiliasi manual, plus pengirim lampiran file PDF/XLSX di WhatsApp/Telegram).

### Gate Review & Uji Fase 5
- **Verifikasi:** Jalankan `TC-MCP-08..14`, `TC-MCP-30..32`, dan `TC-MCP-54..57`.
- **Kriteria Lanjut:** Pelanggan `admin`, anggota non-owner di grup `assistant`, serta Owner paket `free` tetap ditolak total (*fail-closed*); AI dilarang menyebut koordinat sel mentah; seluruh flow WA/TG -> Postgres -> Sheets berjalan deterministik.

---

## Fase 6 — Integrasi UI Dashboard Web & Ekspansi Dokumen Umum (`doc_*`)
**Tujuan:** Menyajikan kontrol antarmuka bagi Owner di Web SvelteKit serta (bila diprioritaskan) membuka dukungan dokumen bisnis naratif (Invoice, Surat Penawaran, Pembaca File Masuk).

### Langkah Pengerjaan
1. **Bagian A (Dashboard Web — Wajib untuk Rilis Produksi):**
   - Aktifkan tombol izin Google Drive (`drive.file`) di [GoogleIntegrationCard.svelte](../../../../web/src/panels/users/kanal/components/GoogleIntegrationCard.svelte) beserta *Google Picker* & tombol *Resync / Audit Struktur*.
   - Tambah halaman/tab `/dokumen` & `/keuangan` di `apps/web` untuk melihat daftar jurnal, subledger, aset, arsip PDF/XLSX `05` (beserta badge `outdated`), & update status NTPN.
   - Uji E2E langsung lewat browser + WhatsApp + Google Drive nyata.
2. **Bagian B (Ekspansi Fase 2 Dokumen Umum — Opsional Lanjutan):**
   - Template JSON + Google Docs/DOCX untuk Invoice, Penawaran, Kwitansi; parser deterministik file masuk (`unpdf`, `mammoth`, `exceljs`); +3 API (`/templates`, `/:id/fields`, `/:id/revert`) & +3 Tool MCP (`doc_list_or_read`, `doc_create_from_template`, `doc_patch_or_revert`) dengan Redis Lock per `document_id` -> uji `TC-MCP-58..60`.

---

## Aturan Baku Selama Pengerjaan Tiap Fase
1. **Satu Fase Selesai = Uji & Review Dulu:** Tidak langsung melompat ke fase berikutnya sebelum checklist uji fase aktif lulus 100% dan disetujui.
2. **Patuh [AGENTS.md](../../../../AGENTS.md):** Maksimal **400 baris/file**, 1 berkas = 1 tanggung jawab, wajib `withOwnerContext`, dan nol sesi `"default"`.
3. **Deploy Bertahap yang Aman:** Saat deploy ke server (`api`, `bot`, `web`), container `meseid-web-1` wajib ikut di-restart apabila `meseid-api-1` atau `meseid-bot-1` di-recreate.
