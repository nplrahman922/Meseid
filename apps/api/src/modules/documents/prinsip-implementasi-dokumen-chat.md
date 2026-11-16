# Prinsip Perancangan & Implementasi Dokumen Berbasis Chat (Meseid Backend)

Dokumen ini menjadi pedoman arsitektur resmi untuk pengembangan modul dokumen (`apps/api/src/modules/documents/`) agar pembuatan, pembacaan, dan pengeditan dokumen dapat dilakukan secara aman, fleksibel, dan konsisten baik melalui **Dashboard Web** maupun **Chat Pribadi & Grup (WhatsApp / Telegram)**.

---

## 1. Tujuan & Filosofi Desain

1. **Template & Schema-Driven (*Bukan* Free-Form Editing):**
   - AI LLM **tidak boleh** menulis ulang atau menimpa struktur file dokumen mentah secara bebas karena berisiko merusak tata letak, rumus spreadsheet, atau bagian lain yang tidak diminta.
   - Setiap dokumen standar memiliki **Kerangka Template** dan **Skema Variabel/Field** yang terdefinisi jelas (misal: `nama_klien`, `tanggal`, `status_bayar`, `items[]`).
   - Mutasi dari chat selalu berbentuk **Patch Variabel Terbatas** (*partial field update*) yang divalidasi oleh backend TypeScript secara deterministik.

2. **Pola Skill Markdown + Tool Contract (Konsep ala MCP):**
   - Setiap jenis dokumen standar dilengkapi berkas panduan Markdown ringan (*Skill Guide*) yang menjelaskan:
     - Daftar variabel/field yang tersedia, tipe data, dan format baku (misal tanggal `YYYY-MM-DD`, nominal numerik tanpa simbol).
     - Pemetaan niat kalimat natural ke field terkait serta larangan/batasan edit.
   - **Dynamic Context Injection:** Panduan Markdown dokumen hanya disuntikkan ke prompt AI ketika pesan terindikasi membahas dokumen atau berada dalam sesi dokumen aktif agar hemat token dan tidak mengganggu percakapan biasa.
   - **Kompatibel Lintas Tier AI (`AGENTS.md`):** Eksekutor backend menerima satu kontrak aksi terstruktur yang sama (`read_doc`, `patch_fields`, `create_doc`, `export_doc`), baik dipanggil via native `tool_calls` (model Pro di `gateway-client.ts`) maupun ekstraksi JSON terstruktur (model Free-Tier di `model-profiles.registry.ts`).

3. **Single Canonical Snapshot -> Multi-Format & Multi-Channel:**
   - Sumber kebenaran isi dokumen adalah **State / Snapshot JSON** dan metadata pada tabel PostgreSQL (`documents` dan `document_versions` di `013_documents_scheduling.sql`) serta fungsi keuangan resmi (`fn_income_statement`, `fn_balance_sheet` di `008_finance_reports.sql`).
   - Dari satu snapshot data yang sama, backend dapat merender output ke berbagai tujuan secara konsisten (PDF, Word `.docx`, Excel `.xlsx`, maupun Google Docs & Google Sheets).

---

## 2. Strategi Integrasi Cloud & Generator Dokumen

### A. Integrasi Google Workspace (Google Docs & Google Sheets)
- **OAuth Scope Minimum (*Least Privilege*):**
  - Gunakan scope `https://www.googleapis.com/auth/drive.file` yang disambungkan secara inkremental di `auth.controller.ts` dan dikelola pada kolom `google_connections.drive_root_folder_id`.
  - Aplikasi hanya mengakses folder kerja `Meseid / <Nama Usaha>` (sesuai kontrak UI di `GoogleIntegrationCard.svelte`) atau file eksisting yang dipilih eksplisit oleh pemilik usaha melalui **Google Picker**.
- **Google Sheets API v4 (Prioritas Dokumen Tabel/Rekap):**
  - Gunakan **Named Ranges** untuk field tunggal dan **Header-Mapped Rows** untuk baris tabel dinamis (`spreadsheets.values.update` / `append`).
  - Rumus `SUM()`, formatting mata uang, dan tata letak kolom milik template asli tetap terjaga.
- **Google Docs API v1 (Prioritas Dokumen Naratif/Surat/Invoice):**
  - Hindari ketergantungan pada placeholder sekali pakai yang hilang setelah penggantian pertama.
  - Gunakan pola **State JSON + Re-render dari Master Template** (atau **Named Ranges** di Docs API) sehingga pengeditan berulang (`v1` -> `v2` -> `v3`) tetap akurat dan idempoten.

### B. Generator Lokal & Batas Memori Server (`mem_limit: 512m`)
- **Larangan Headless Browser / Office Suite:** Dilarang menggunakan Puppeteer, Chromium, atau LibreOffice di dalam container `api` karena boros memori dan rawan OOM pada batas `512m`.
- **Library Ringan Pure JS/TS:**
  - **PDF:** `pdfmake` atau `pdf-lib` (deklaratif berbasis JSON, latensi rendah, RAM ringan).
  - **Word (`.docx`):** `docx`.
  - **Excel (`.xlsx`):** `exceljs` (mendukung format Rupiah dan rumus Excel asli).
- **Hybrid Storage Adapter (`DocumentStorageAdapter`):**
  - File biner **tidak boleh** disimpan di PostgreSQL (*Metadata Only*).
  - Penyimpanan utama/cache menggunakan disk lokal terisolasi per `owner_id` agar fitur unduh dashboard dan kirim file via WhatsApp/Telegram tetap berfungsi meski Google Drive belum dihubungkan. Jika Drive terhubung, sinkronisasi berjalan lewat adapter Google Drive dan mencatat `drive_file_id`, `drive_revision_id`, serta `checksum` SHA-256 pada `document_versions`.

### C. Pembacaan Dokumen Masuk (*Deterministic Parse First, AI Last*)
- Jika mendukung pembacaan file yang diunggah/dikirim (`PDF`, `DOCX`, `XLSX`) untuk konteks AI atau Knowledge Base:
  1. Ekstrak teks lebih dulu secara deterministik (`unpdf`/`pdfjs-dist`, `mammoth`, `exceljs` -> tabel Markdown) tanpa membakar token AI.
  2. Gunakan jalur Vision OCR (`media-preprocessor.ts`) hanya jika dokumen berupa gambar/foto atau PDF hasil scan tanpa layer teks.
  3. Untuk pencarian konten dokumen, manfaatkan **PostgreSQL Full-Text Search (`tsvector`) + `pg_trgm`** terlebih dahulu sambil tetap mematuhi pemisahan data internal (`is_internal`) dan publik.

---

## 3. Aturan Khusus Eksekusi di Chat Biasa & Grup

Fitur dokumen chat wajib aman saat berjalan di grup WhatsApp/Telegram yang berisi banyak anggota:

1. **Otorisasi & Hak Mutasi (*Fail-Closed*):**
   - Verifikasi identitas pengirim mengacu pada aturan kepemilikan (`access-gate.ts`: `isVerifiedOwner` / daftar editor terotorisasi milik tenant).
   - Anggota grup yang tidak memiliki hak editor **dilarang** mengubah dokumen bisnis secara langsung; permintaan dari non-editor hanya bersifat baca-saja (jika diizinkan) atau ditahan untuk konfirmasi Owner.
2. **Trigger & Pembatasan Kebisingan Grup:**
   - Eksekusi di grup mematuhi `passesGroupTriggerGate` (`group-trigger-evaluator.ts`), sehingga bot hanya memproses perintah dokumen saat di-mention `@bot` atau ketika membalas (*reply*) pesan bot.
3. **Resolusi Konteks Dokumen Aktif (`chat_id` Scope):**
   - Simpan referensi dokumen aktif per `chat_id` di Redis dengan TTL terbatas untuk memahami perintah singkat (*"ubah tanggalnya jadi besok"*), serta prioritaskan konteks dari pesan yang di-reply (`quoted_text`).
   - Jika target dokumen ambigu (misalnya ada lebih dari satu dokumen serupa yang aktif) atau nilai field tidak valid, bot **wajib meminta klarifikasi** dan dilarang menebak.
4. **Anti-Race Condition (*Distributed Lock*):**
   - Setiap operasi edit wajib mengambil **Redis Lock per `document_id`** agar perintah berurutan atau bersamaan dari beberapa anggota grup dieksekusi antri dan tidak saling menimpa.
5. **Audit Trail, Transparansi Balasan, & Undo:**
   - Setiap mutasi sukses wajib mencatat `checksum`, `version_no` baru di `document_versions`, identitas pemicu, dan ringkasan diff (`nilai lama -> nilai baru`).
   - Balasan bot wajib menampilkan ringkasan perubahan field secara eksplisit (termasuk tautan dokumen Drive bila tersedia) dan menyediakan alur pembatalan/revert ke versi sebelumnya.

---

## 4. Kepatuhan Arsitektur `AGENTS.md`

1. **1 Berkas = 1 Fungsi Operasi:** Modul `apps/api/src/modules/documents/` wajib dipecah menjadi `actions/`, `controllers/`, `skills/` (catatan Markdown & schema template), `renderers/`, dan `storage/` dengan batas ukuran < 400 baris (target 30–150 baris) per berkas.
2. **Multi-Tenant RLS Mutlak:** Seluruh akses ke `documents`, `document_versions`, `google_connections`, dan `knowledge_base` wajib berjalan di dalam `withOwnerContext(ownerId, userId, tx)` dan menyaring berdasarkan `owner_id`.
3. **Tanpa Mode Bypass / Default:** Tidak ada akses lintas tenant atau sesi fallback `"default"`; kegagalan validasi izin atau token Google harus ditolak secara eksplisit (*fail-closed*).
