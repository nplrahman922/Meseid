# Aturan Arsitektur & Prinsip Kode Proyek Meseid

Dokumen ini berisi aturan baku dan prinsip arsitektur yang **WAJIB** dipatuhi dalam setiap pembuatan, modifikasi, dan refactoring kode di masa mendatang pada proyek Meseid.

---

## 1. Prinsip "1 Berkas = 1 Fungsi Operasi" (File-Level SRP / Action-Based)
Terutama pada kode backend (`apps/api` dan `apps/bot`), **DILARANG KERAS** menggabungkan operasi multi-task atau seluruh siklus CRUD ke dalam satu file model/controller/service raksasa.

### Aturan Baku:
1. **Pemisahan Operasi CRUD:**
   - Setiap operasi spesifik seperti *Create*, *Read/Get*, *List*, *Update*, *Delete*, *Clean Sync*, atau *Verify* harus memiliki berkas mandiri.
   - Contoh struktur modul:
     ```
     modules/<domain>/
     ├── actions/
     │   ├── create-<entity>.action.ts
     │   ├── read-<entity>.action.ts
     │   ├── list-<entity>.action.ts
     │   ├── update-<entity>.action.ts
     │   ├── delete-<entity>.action.ts
     │   └── sync-<entity>.action.ts
     ├── controllers/
     │   ├── create-<entity>.controller.ts
     │   ├── read-<entity>.controller.ts
     │   ├── list-<entity>.controller.ts
     │   ├── update-<entity>.controller.ts
     │   └── delete-<entity>.controller.ts
     ├── <domain>.types.ts
     └── index.ts
     ```
2. **Pemisahan Pipeline Kompleks (Chat Engine & AI Adapter):**
   - Service yang kompleks dilarang menjadi *God Object*. Wajib dipecah menjadi modul pipeline terfokus (misal: `memory-window.reader.ts`, `context-builder.ts`, `primary-generator.ts`, `guardrail-auditor.ts`, `discussion-orchestrator.ts`, `message-persister.ts`).
   - File service utama (`chat.service.ts` atau `ai.adapter.ts`) hanya berfungsi sebagai *pipeline runner / coordinator facade* dengan panjang < 100 baris.
3. **Pemisahan Gateway Bot (`apps/bot`):**
   - Modul bot wajib memisahkan `session/` (lifecycle), `auth/` (Redis sync), `events/` (QR & connection handler), dan `dispatch/` (debouncing & typing pacer).

---

## 2. Batas Ukuran Berkas (*File Line Limits*)
- **Target Ideal:** 30 – 150 baris per file.
- **Batas Keras:** Tidak ada file yang melebihi **400 baris** di seluruh codebase (`apps/api`, `apps/bot`, maupun `apps/web`).

---

## 3. Ketentuan Lingkungan & Database
1. **Mode Produksi Database Murni & Larangan Sesi "Default":**
   - Tidak menggunakan mode *development bypass* melalui `.env`. Seluruh konfigurasi dan identitas bot harus dibaca secara riil dari tabel PostgreSQL (`owners`, `bot_configs`, `channel_connections`, `knowledge_base`).
   - **DILARANG KERAS** menyediakan atau menginisialisasi sesi fallback/dev bernama `"default"` pada `apps/bot` maupun `apps/api`.
   - Tidak boleh ada *autostart* sesi bot WhatsApp tanpa `owner_id` (seperti `initFromEnv` dengan sesi `'default'`).
   - Seluruh sesi kanal (WhatsApp, Telegram, dll) **WAJIB** terikat secara mutlak pada identitas tenant pemilik (`owner_id` / akun Gmail) dengan format `owner_<owner_id>`. Jika `owner_id` tidak valid atau tidak ditemukan, sistem **HARUS GAGAL (fail-closed)** dan dilarang dialihkan ke sesi fallback `"default"`.
   - Satu nomor WhatsApp hanya boleh terhubung ke satu akun pemilik bisnis. Login ulang oleh akun Gmail yang sama harus dikenali sebagai *seamless reconnect*, sedangkan upaya klaim oleh akun bisnis berbeda wajib ditolak dan memicu proteksi keamanan.
2. **Multi-Tenant RLS Compliance:** Setiap query mutlak memfilter data berdasarkan `owner_id`.
3. **100% Free-Tier AI Models:** Menggunakan model gratis dari Vercel AI Gateway / OpenRouter dengan fallback dinamis dan Guardrail Validator sekunder.

---

## 4. Standar Antarmuka UI, Ikon SVG pada Tombol, & Larangan Emoji (`apps/web`)
1. **Larangan Emoji & Simbol Mentah di UI:**
   - **DILARANG** menggunakan emoji (`🚀`, `⚠️`, `🛡️`, `📬`, `📅`, `🔄`, `❌`, `✅`, `🔒`, `💬`, `❓`, dll.) maupun karakter simbol mentah yang dirender berbeda antar-OS (seperti `↗`, `⚙`, `★`, `✕`, `✓`) sebagai pengganti ikon UI.
   - Seluruh indikator visual wajib menggunakan **inline SVG** dengan gaya *stroke* seragam (`stroke-width="2"`, `stroke-linecap="round"`, `stroke-linejoin="round"`) yang menyatu dengan palet desain Meseid.
2. **Aturan Wajib Ikon SVG pada Tombol & Tautan Aksi:**
   - Setiap kali membuat atau memodifikasi tombol dengan label teks (misalnya *Unduh*, *Ekspor Data*, *Hapus*, *Baca Kebijakan Privasi*, *Tautkan Bot*, *Sinkronkan*, *Edit*, *Tambah*, *Pengaturan*, dll.), jika tersedia ikon SVG yang cocok dengan konteksnya, **WAJIB** menyandingkan ikon SVG di samping teks (atau mengganti teks dengan tombol ikon SVG yang bersih dilengkapi `title` dan `aria-label` untuk aksi tabel yang padat seperti *Edit*, *Hapus*, *Unduh*, *Ubah Isi*, *Riwayat*, dan *Muat Ulang*).
   - Tautan eksternal (seperti Google Drive, Google Sheets, Midtrans, WhatsApp) wajib menggunakan ikon SVG kontekstual (`Folder` / `Table` / `ExternalLink` / panah diagonal SVG) dan tidak memakai karakter teks `↗`.

---

## 5. Standar Git Workflow, Pull Request, & Release Versioning (PR-Only ke `main`)
Seluruh perubahan kode, konfigurasi, maupun fitur baru pada proyek Meseid **WAJIB** melalui alur **Pull Request** ke branch `main`:

1. **Larangan Push Langsung ke `main`:**
   - **DILARANG** melakukan commit atau `git push` langsung ke branch `main`.
   - Setiap pekerjaan wajib dimulai dari branch terpisah sesuai konvensi nama:
     - `feat/<nama-fitur>` (fitur baru, mis. `feat/mesi-studio-mcp`)
     - `fix/<nama-bug>` (perbaikan bug)
     - `chore/<nama-tugas>` (dokumentasi, CI/CD, refactoring non-fitur)
2. **Wajib Pull Request & CI Hijau Sebelum Merge:**
   - Semua perubahan dibuka sebagai **Pull Request ke `main`**.
   - Merge ke `main` hanya boleh dilakukan setelah seluruh status check **CI Verification** lulus (`API Unit Tests`, `Web Tests & Production Build`, `Bot Tests & TypeScript Build`).
   - Setelah PR di-merge ke `main`, pipeline **Deploy Production (Meseid)** akan otomatis mem-backup DB, men-deploy service terkait ke `/opt/meseid-prod`, dan memverifikasi `/api/health`.
3. **Semantic Versioning & Backward-Compatible Migrations:**
   - Rilis signifikan diberi tag SemVer (`vMAJOR.MINOR.PATCH`) sesuai file `VERSION` agar **Rollback Production (Meseid)** bisa dilakukan 1-klik kapan saja.
   - Setiap migrasi SQL baru wajib **backward-compatible** (pola *Expand-and-Contract*: jangan langsung menghapus kolom/tabel aktif dalam satu rilis yang sama).
