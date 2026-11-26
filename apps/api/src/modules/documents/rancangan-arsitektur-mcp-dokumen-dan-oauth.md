# Rancangan Final & Perbaikan Implementasi MCP Dokumen, Pembukuan, & Google OAuth (Meseid)

Dokumen ini merangkum penyempurnaan arsitektur **MCP Dokumen & Pembukuan SAK EMKM** berdasarkan hasil tinjauan menyeluruh terhadap kesiapan repositori, pemetaan *use case* ke API/MCP, kepemilikan akun Google per-tenant, serta perbaikan mekanisme **Incremental Google OAuth** agar Login Gmail, Google Calendar, dan Google Drive/Sheets/Docs bekerja harmonis tanpa saling memutus token.

Dokumen ini melengkapi [prinsip-implementasi-dokumen-chat.md](./prinsip-implementasi-dokumen-chat.md) dan [rancangan-pola-mcp-pembukuan.md](./rancangan-pola-mcp-pembukuan.md) dengan kepatuhan mutlak pada [AGENTS.md](../../../../AGENTS.md).

---

## 1. Status Kesiapan Repositori Saat Ini

| Komponen | Sudah Tersedia di Repo | Masih Perlu Dibangun / Diperbaiki |
| :--- | :--- | :--- |
| **Skema DB & SQL Laporan** | `accounts`, `jurnal_umum`, `jurnal_baris` (`004`–`005`), `documents`, `document_versions` (`013`), `fixed_assets`, `transaction_evidences`, `owners.npwp/taxpayer_type` (`038`), View & Fungsi `fn_balance_sheet`, `fn_trial_balance`, `fn_fixed_assets_schedule`, `fn_financial_ratios`, `fn_monthly_revenue_breakdown`, `fn_spt_annual_summary` (`008`, `039`–`040`), `google_connections.drive_root_folder_id` (`002`). | Migrasi `042_finance_mcp_bindings_and_row_map.sql` (`finance_sheet_bindings` & `finance_sheet_row_map` + RLS). |
| **OAuth Google** | `DefaultGoogleOAuthAdapter` (`oauth/google.ts`), `googleAuthRedirectController` (`?features=calendar`), guard SSO->Calendar di `upsert-google-connection.action.ts`. | Tambah `include_granted_scopes=true`, dukungan `features=drive` & gabungan `calendar,drive`, serta aturan **Never Downgrade Scopes** (lindungi Calendar + Drive). |
| **Adapter Workspace & Renderer** | `google-calendar` adapter, UI `GoogleIntegrationCard.svelte` (kontrak folder `Meseid / <Nama Usaha>` + `drive.file`). | Adapter `google-workspace` (Drive/Sheets/Docs + `DeveloperMetadata`), renderer ringan `.pdf` (`pdfmake`/`pdf-lib`), `.xlsx` (`exceljs`), `.docx`. |
| **API & Tool MCP** | `apps/api/src/routes/owner.ts` belum memiliki route `/dokumen/*` dan `/keuangan/*`. | **20 API Fase 1** (+3 API Fase 2), **7 Tool MCP `finance_*`** (+3 Tool `doc_*`), serta Dynamic Markdown Skills (`skill-01..04.md`). |

---

## 2. Arsitektur Akun Google & Perbaikan OAuth Inkremental

### A. Pembagian Peran: Akun Developer vs Akun Owner (Per-Tenant)
1. **Akun Developer (Global di Google Cloud Console):**
   - Menyimpan kredensial tunggal aplikasi (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`) dengan API aktif: `Google Drive API`, `Google Sheets API`, dan `Google Docs API`.
   - File template `01`–`04` pada Drive developer berfungsi sebagai **cetak biru/referensi desain**, **bukan** tempat menyimpan data pelanggan.
2. **Akun Google Owner (Per-Tenant di `google_connections`):**
   - Setiap Owner menghubungkan akun Google miliknya sendiri menggunakan scope minimal **`https://www.googleapis.com/auth/drive.file`** (sejalan dengan kontrak di `GoogleIntegrationCard.svelte`).
   - Scope `drive.file` mencakup akses Google Drive, Google Sheets, dan Google Docs **khusus** pada folder/file buatan Meseid (`Meseid / <Nama Usaha>`) atau yang dipilih eksplisit lewat Google Picker.
   - **Inisialisasi Template Bebas Ketergantungan Token Developer:** Saat Owner menekan inisialisasi workspace, backend Meseid membuat 4 Spreadsheet SAK EMKM langsung di Drive milik Owner menggunakan blueprint lokal server + token OAuth Owner.
   - **Hybrid Fallback:** Jika Owner belum menghubungkan Google Drive, pencatatan PostgreSQL serta ekspor `.pdf`/`.xlsx` lokal di Dashboard & chat tetap berjalan normal.

### B. Perbaikan Mekanisme OAuth Agar Tidak Saling Mematikan Token
Celah di kode saat ini: `DefaultGoogleOAuthAdapter.getAuthorizationUrl` (`oauth/google.ts`) belum mengirim `include_granted_scopes=true`, dan `upsertGoogleConnectionTokensAction` hanya memeriksa scope Calendar (`hasCalendarScopeList`). Jika Drive langsung ditambahkan tanpa perbaikan, menghubungkan Drive belakangan akan menerbitkan token baru tanpa izin Calendar dan menimpa token Calendar lama hingga error 403.

**3 Perbaikan Wajib Sebelum Integrasi Drive/Sheets/Docs:**
1. **`oauth/google.ts` (`getAuthorizationUrl`):** Tambahkan parameter **`include_granted_scopes: "true"`** agar setiap persetujuan izin baru otomatis digabungkan Google dengan izin lama yang pernah disetujui user tersebut.
2. **`auth.controller.ts` (`googleAuthRedirectController`):**
   - Dukung parameter fitur majemuk (`?features=calendar`, `?features=drive`, atau `?features=calendar,drive`).
   - Jika Owner terautentikasi menambah fitur baru (misal sudah punya `calendar`, lalu menekan *Hubungkan Drive*), sertakan juga scope fitur aktif eksisting dari `google_connections` agar layar konsen selalu meminta superset izin yang utuh.
3. **`upsert-google-connection.action.ts` (*Never Downgrade Scopes*):**
   - Perluas helper pengecekan menjadi `hasCalendarScopeList` & `hasDriveFileScopeList`.
   - **Login SSO biasa (`openid email profile`):** Jika `google_connections` milik Owner sudah memiliki izin istimewa (`calendar` dan/atau `drive.file`), login SSO **dilarang** menimpa token & refresh token eksisting.
   - **Pembaruan fitur (`calendar` / `drive`):** Pastikan token masuk tidak menghilangkan scope aktif yang sudah ada sebelumnya kecuali Owner mencabut akses secara eksplisit via tombol *Cabut akses Google*. Jika scope yang kembali berkurang (*partial consent*), tolak pembaruan token lama secara aman (*fail-closed*) dengan pesan peringatan jelas.

---

## 3. Peta Use Case Lengkap (`UC-01` s.d. `UC-16`)

### Klaster A — Setup & Sinkronisasi Workspace Google Drive (Fase 1)
| ID | Use Case | Aktor & Jalur | Ringkasan Alur |
| :-: | :--- | :--- | :--- |
| **UC-01** | Inisialisasi Workspace & Binding Template `01`–`04` | Owner via Dashboard (`/kanal`, `/dokumen`) | Buat folder `Meseid / <Nama Usaha>` (`01`–`05`), generate 4 Spreadsheet dari blueprint server atau ikat file Google Picker ke `finance_sheet_bindings`. |
| **UC-02** | Cek Status Workspace & Tahun Buku | Owner via Dashboard / Chat Asisten | Tampilkan status koneksi `drive.file`, ID/link 4 Sheet aktif + Folder `05`, dan tahun buku aktif. |
| **UC-03** | Audit & Resync Integritas Sheet (*Self-Healing*) | Owner via Dashboard / Chat | Bandingkan `row_checksum` vs PostgreSQL; perbaiki baris bergeser atau bangun ulang tab laporan `03`–`04`. |

### Klaster B — CRUD Pembukuan, Bukti, Subledger, & Aset (Fase 1)
| ID | Use Case | Aktor & Jalur | Ringkasan Alur |
| :-: | :--- | :--- | :--- |
| **UC-04** | Catat Transaksi dari Teks/Suara/Struk Foto (*Create*) | Owner via Chat Asisten / Dashboard | Validasi Debit=Kredit -> simpan `jurnal_umum`, `jurnal_baris`, `transaction_evidences` -> tulis ke `Data_Jurnal`, `Buku_Kas` (khusus `is_cash`), & `Manajemen_Bukti` + `DeveloperMetadata`. |
| **UC-05** | Konfirmasi & Audit Selisih Struk OCR | Owner via Chat (`pending_actions`) / Dashboard | Tahan transaksi bila nominal struk OCR != jurnal atau keyakinan rendah; tandai `mismatch` di `Manajemen_Bukti` sampai diverifikasi. |
| **UC-06** | Cari & Baca Entri Transaksi/Kas/Bukti (*Read*) | Owner via Chat Asisten / Dashboard | Pencarian berdasar tanggal/nominal/kata kunci; keluarkan daftar bernomor (`JU-YYYYMM-XXXX`, `AST-XXX`) untuk mencegah salah target edit/hapus. |
| **UC-07** | Edit Nominal/Tanggal/Deskripsi/Akun (*Update*) | Owner via Chat / Dashboard | Lacak baris via `DeveloperMetadata` + `finance_sheet_row_map` -> cek `row_checksum` (peringatkan bila ada edit manual di Sheets) -> update Postgres & patch sel + *Ripple Sync*. |
| **UC-08** | Batalkan / Hapus Transaksi (*Reverse / Delete*) | Owner via Chat / Dashboard | Default membuat **Jurnal Pembalik (`reversal`)**; opsi `physical_delete` menghapus baris di Sheets sambil memperbaiki rumus saldo berjalan baris `R+1` agar bebas `#REF!`. |
| **UC-09** | Catat & Lunasi Utang/Piutang | Owner via Chat / Dashboard | Catat kredit/cicilan ke `buku_pembantu` -> sinkron ke Template 02 (`Buku_Utang`, `Buku_Piutang`, `Utang_Piutang`). |
| **UC-10** | Catat Aset Tetap & Penyusutan | Owner via Chat / Dashboard | Tambah aset ke `fixed_assets` -> sinkron jadwal penyusutan `fn_fixed_assets_schedule` ke Template 02 (`Buku_Aset_Tetap`). |

### Klaster C — Laporan Keuangan, Helper SPT, & Ekspor Terfilter (Fase 1)
| ID | Use Case | Aktor & Jalur | Ringkasan Alur |
| :-: | :--- | :--- | :--- |
| **UC-11** | Query Laporan Keuangan & Rasio Periode `A..B` | Owner via Chat Asisten / Dashboard | Baca read-only dari `fn_income_statement`, `fn_balance_sheet`, `fn_trial_balance`, `fn_financial_ratios`, `fn_monthly_revenue_breakdown`. |
| **UC-12** | Cek Ringkasan SPT Tahunan & Update Status NTPN | Owner via Chat / Dashboard | Baca `fn_spt_annual_summary` (`Template 04`); mutasi terbatas hanya pada sel status setor & nomor NTPN. |
| **UC-13** | Ekspor Laporan Filter `Tanggal A` s.d. `Tanggal B` | Owner via Chat Asisten / Dashboard | Render `.pdf` & `.xlsx` sesuai rentang hari (`daily` / `weekly` / `monthly` / `annual`) -> arsipkan di Folder `05 - Arsip Ekspor Laporan` + `documents` + kirim lampiran/tautan. |

### Klaster D — Dokumen Bisnis Umum & Pembaca File Masuk (Fase 2)
| ID | Use Case | Aktor & Jalur | Ringkasan Alur |
| :-: | :--- | :--- | :--- |
| **UC-14** | Buat & Edit Dokumen Template (Invoice/Penawaran/Surat) | Owner via Dashboard / Chat | Patch JSON field terstruktur di bawah Redis Lock per `document_id` -> render PDF / DOCX / Google Docs. |
| **UC-15** | Baca & Ringkas File Dokumen (`.pdf`/`.docx`/`.xlsx`/Docs) | Owner via Chat / Dashboard | Ekstrak teks deterministik dulu (`unpdf`/`mammoth`/`exceljs`), Vision OCR hanya untuk PDF scan/gambar. |
| **UC-16** | Riwayat Versi, Unduh Ulang, & Revert Dokumen | Owner via Dashboard / Chat | Daftar dokumen di `/dokumen`, unduh biner, atau pulihkan ke `version_no` sebelumnya. |

---

## 4. Pemetaan Endpoint API (`/api/owner/...`)

Mengikuti aturan [AGENTS.md](../../../../AGENTS.md) (**1 endpoint = 1 controller & 1 action terpisah**, target 30–150 baris/file):

### A. Fase 1 — Fokus Pembukuan & Arsip SAK EMKM (20 API)
1. **Workspace Google Drive & Sheets (4 API):**
   - `GET /api/owner/dokumen/workspace/status` (UC-02)
   - `POST /api/owner/dokumen/workspace/init` (UC-01)
   - `PUT /api/owner/dokumen/workspace/bind` (UC-01)
   - `POST /api/owner/dokumen/workspace/resync` (UC-03)
2. **Keuangan & Subledger SAK EMKM (13 API):**
   - `GET /api/owner/keuangan/accounts` (UC-04, 07)
   - `GET /api/owner/keuangan/journals` (UC-06)
   - `POST /api/owner/keuangan/journals` (UC-04)
   - `PUT /api/owner/keuangan/journals/:id` (UC-07)
   - `DELETE /api/owner/keuangan/journals/:id` (UC-08)
   - `PATCH /api/owner/keuangan/evidences/:id/verify` (UC-05)
   - `GET /api/owner/keuangan/subledger` (UC-09)
   - `POST /api/owner/keuangan/subledger/settle` (UC-09)
   - `GET /api/owner/keuangan/assets` (UC-10)
   - `POST /api/owner/keuangan/assets` (UC-10)
   - `GET /api/owner/keuangan/reports` (UC-11)
   - `GET /api/owner/keuangan/tax-summary` (UC-12)
   - `PATCH /api/owner/keuangan/tax-ntpn` (UC-12)
3. **Pusat Arsip & Ekspor Laporan (3 API):**
   - `GET /api/owner/dokumen` (UC-13, 16)
   - `POST /api/owner/dokumen/export-finance` (UC-13)
   - `GET /api/owner/dokumen/:id/download` (UC-13, 16)

### B. Fase 2 — Ekspansi Dokumen Bisnis Umum (+3 API = Total 23 API)
- `POST /api/owner/dokumen/templates` (UC-14)
- `PATCH /api/owner/dokumen/:id/fields` (UC-14)
- `POST /api/owner/dokumen/:id/revert` (UC-16)

---

## 5. Katalog Tool MCP & Kontrak Eksekusi AI

Daripada mengekspos 23 endpoint mentah ke LLM, sistem menyederhanakan menjadi **7 Tool MCP Inti (Fase 1)** + **3 Tool MCP Ekspansi (Fase 2)** yang dipasangkan dengan **Dynamic Markdown Skill Injection**:

| Paket | Nama Tool MCP | Use Case | Aksi & Pengaman Deterministik Backend |
| :---: | :--- | :---: | :--- |
| **Fase 1** | `finance_record_transaction` | UC-04, 05, 09, 10 | Validasi Debit=Kredit, buat entri Postgres (`jurnal` / `subledger` / `asset`), tahan di `pending_actions` jika OCR ragu, enqueue sync Template 01/02. |
| **Fase 1** | `finance_search_entries` | UC-06, 05 | Pencarian aman by `owner_id` (tanggal, nominal, kata kunci, status bukti), keluarkan referensi `JU-*` / `AST-*`. |
| **Fase 1** | `finance_update_entry` | UC-07, 05 | Lacak baris riil via `DeveloperMetadata` + `finance_sheet_row_map`, cek `row_checksum`, update Postgres, patch sel & picu Ripple Sync. |
| **Fase 1** | `finance_delete_or_reverse` | UC-08 | Wajib konfirmasi; default buat `reversal` atau hapus fisik disertai perbaikan rumus baris `R+1` & header `SUM`. |
| **Fase 1** | `finance_query_report` | UC-11, 12 | Query read-only laporan SQL/Named Ranges (`laba_rugi`, `neraca`, `neraca_saldo`, `rasio_der`, `kas`, `spt_annual`) filter `from..to`. |
| **Fase 1** | `finance_update_tax_ntpn` | UC-12 | Khusus memperbarui kolom status setor / NTPN pada Template 04 tanpa mengubah angka kalkulasi pajak. |
| **Fase 1** | `finance_export_period_report` | UC-13, 02 | Render `.pdf` / `.xlsx` filter `Tanggal A..B` (ramah RAM `512m`), unggah ke Folder `05`, simpan `documents` + `document_versions`. |
| **Fase 2** | `doc_list_or_read` | UC-15, 16 | Cari arsip `documents` atau ekstrak teks deterministik dari `.pdf`/`.docx`/`.xlsx`/Docs. |
| **Fase 2** | `doc_create_from_template` | UC-14 | Buat dokumen bisnis baru tervalidasi skema JSON template (Invoice/Penawaran/Surat). |
| **Fase 2** | `doc_patch_or_revert` | UC-14, 16 | Patch field atau revert versi dokumen dengan **Redis Lock per `document_id`** & audit diff. |

---

## 6. Aturan Keamanan, Kepatuhan `AGENTS.md`, & Target Pengujian

### A. Gerbang Keamanan & Otorisasi MCP Pembukuan (*Fail-Closed*)
1. **3 Kunci Wajib Aktif Bersamaan (AND Logic):** Tool `finance_*` & `skill-01..04.md` **hanya dimuat dan diizinkan** apabila:
   - `persona === "assistant"` (bukan mode toko `admin`),
   - `isVerifiedOwner === true` (nomor pengirim adalah pemilik sah — sekalipun grup memakai mode `assistant` pada Fix #3 untuk kalender, mutasi pembukuan SAK EMKM, bukti pajak, & laporan tetap terisolasi hanya untuk Owner terverifikasi agar data NPWP/omzet tidak bocor ke anggota non-owner), dan
   - Paket berlangganan **`tier === "pro"`** aktif (`getOwnerSubscriptionTierAction`).
2. **Isolasi Multi-Tenant & Concurrency:** Seluruh query dalam `withOwnerContext(ownerId, userId, tx)`, mutasi Google Sheets memakai **Redis Lock per `owner_id`**, mutasi dokumen umum memakai **Redis Lock per `document_id`**, dan refresh Template 03/04 di-*debounce* 3–5 detik.
3. **Batas Ukuran Berkas (`AGENTS.md`):** Pemecahan modul ke `apps/api/src/adapters/google-workspace/`, `apps/api/src/modules/finance/` (`skills/`, `actions/`, `controllers/`, `tracking/`, `sync/`, `mcp/`), dan `apps/api/src/modules/documents/` (`renderers/`, `storage/`, `actions/`, `controllers/`) dengan batas **< 400 baris/file** (target 30–150 baris).

### B. Rencana Matriks Pengujian Wajib (Saat Implementasi)
1. **OAuth Inkremental & Scope Guard:** Login SSO biasa tidak menimpa `calendar`/`drive.file`; tambah `drive.file` mempertahankan `calendar` (tidak 403); penolakan parsial (*downgrade scope*) ditolak aman (*fail-closed*).
2. **Auth Gate 3 Kunci MCP:** Mode `admin`, anggota non-owner di grup `assistant`, serta akun paket `free`/`basic` wajib ditolak *fail-closed* dan tidak mendapat injeksi `skill-01..04.md`.
3. **Pelacakan Baris & Anti-`#REF!`:** Simulasi sisip baris *backdated* dan hapus baris fisik pada `Buku_Kas` memverifikasi `DeveloperMetadata` + perbaikan rumus baris `R+1` serta *conflict warning* saat `row_checksum` berubah manual.
4. **Ripple Sync & Concurrency Lock:** Edit beruntun 3 transaksi pada rentang waktu singkat memicu patch instan Template 01/02 dan 1x *debounced refresh* Template 03/04 tanpa tabrakan lock.
5. **Ekspor Filter `Tanggal A..B` & Limit RAM:** Pengujian generasi `.pdf` + `.xlsx` untuk rentang harian, mingguan, bulanan, dan tahunan menghasilkan file valid, tersimpan di `documents` + `document_versions` + Folder Drive `05`, dan aman dalam batas container `512m`.
