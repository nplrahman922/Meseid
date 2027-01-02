<div align="center">

<img src="apps/web/static/favicon.svg" alt="Logo Meseid" width="96" />

# Meseid

**Asisten bisnis AI di WhatsApp dan Telegram untuk UMKM.**
_Just text it. We'll do the books._

[English](README.md) | **Bahasa Indonesia**

![Versi](https://img.shields.io/badge/version-v2.4.0-1DD205)
![Runtime](https://img.shields.io/badge/runtime-Bun%20%7C%20Node.js%2022-black)
![Backend](https://img.shields.io/badge/backend-Elysia.js%20%7C%20Hono-0E6B2B)
![Frontend](https://img.shields.io/badge/frontend-SvelteKit%205%20%2B%20Tailwind%204-orange)
![Database](https://img.shields.io/badge/database-PostgreSQL%2016%20%2B%20RLS-blue)
![Cache](https://img.shields.io/badge/cache-Redis%207-DC382D)
![Docker](https://img.shields.io/badge/deploy-Docker%20Compose-2496ED)
![Lisensi](https://img.shields.io/badge/license-AGPL--3.0-purple)

</div>

---

## Daftar Isi

- [Tentang Proyek](#tentang-proyek)
- [Fitur Utama](#fitur-utama)
- [Arsitektur dan Alur Data](#arsitektur-dan-alur-data)
- [Tech Stack](#tech-stack)
- [Struktur Folder](#struktur-folder)
- [Instalasi & Menjalankan dengan Docker](#instalasi--menjalankan-dengan-docker)
- [Setup Lokal Manual (Non-Docker)](#setup-lokal-manual-non-docker)
- [Konfigurasi Environment](#konfigurasi-environment)
- [Pengujian, CI/CD, dan Alur Rilis](#pengujian-cicd-dan-alur-rilis)
- [Keamanan dan Privasi](#keamanan-dan-privasi)
- [Penulis dan Lisensi](#penulis-dan-lisensi)

---

## Tentang Proyek

**Meseid** adalah platform asisten bisnis AI *multi-tenant* untuk pelaku UMKM yang berjalan langsung di **WhatsApp** dan **Telegram**, sehingga pemilik usaha maupun pelanggan tidak perlu memasang aplikasi tambahan. Pemilik usaha (Owner) cukup mengirim teks, pesan suara, foto struk, atau dokumen untuk mencatat pembukuan *double-entry*, menyusun laporan keuangan, mengelola jadwal, serta mengotomasi layanan pelanggan 24/7 berbasis Knowledge Base usaha.

### Peran Pengguna

| Peran            | Deskripsi                                                                                                                      | Antarmuka                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| **Owner**        | Pelaku UMKM pemilik bisnis yang mengelola transaksi, laporan, jadwal, Knowledge Base, persona bot, kanal, dan follow-up.       | WhatsApp / Telegram (mode Asisten) & Dashboard Web   |
| **Pelanggan**    | Pembeli/calon pelanggan yang chat ke akun bisnis. Hanya dijawab dari Knowledge Base & spreadsheet publik; nol akses internal.  | WhatsApp / Telegram (mode Admin Toko)                |
| **Admin Sistem** | Memantau kesehatan sistem, provider/model AI, pemakaian token, paket langganan, log error, dan status akun (hanya metadata).   | Panel Admin Web                                      |

---

## Fitur Utama

### 1. Mesin AI Dual-Persona & Secondary Guardrail Judge
- **Asisten Pemilik (`assistant`)**: Co-pilot operasional pribadi untuk pembukuan, analisis keuangan, OCR nota/struk, pembacaan dokumen, dan manajemen jadwal.
- **Admin Toko (`admin`)**: Layanan pelanggan 24/7 yang patuh penuh pada Knowledge Base publik usaha, jam operasional, dan aturan khusus persona.
- **Loop Kritik & Penyempurnaan**: Setiap draf balasan ke pelanggan diaudit oleh *Secondary Guardrail Judge* yang memahami riwayat percakapan multi-turn untuk mencegah halusinasi maupun kebocoran data internal.

### 2. Knowledge Base, Live Google Sheets, Media & Multi-Bubble Natural Reply
- **Knowledge Base Statis & Lampiran Foto**: Mendukung kategori dinamis, visibilitas publik vs. internal, dan hingga 3 foto per entri (katalog, daftar harga, kode QRIS) dengan proteksi *cooldown* anti-spam.
- **Balasan Multi-Pesan Natural (1–3 Bubble)**: Mode Admin Toko dapat memecah balasan panjang atau template menjadi 1–3 gelembung pesan berurutan dengan jeda mengetik alami (`typing`/`composing`). Dilengkapi saklar global di **Persona Bot** serta opsi per-entri **Kirim sebagai Bubble Pesan Terpisah** (`send_as_separate_bubble`) agar formulir dan template mudah di-*copy-paste* pelanggan.
- **Live Spreadsheet Knowledge Base (Google Sheets)**: Menghubungkan Google Sheets secara langsung via Google Picker (`drive.file`), buat baru di Drive (+ impor CSV), atau tautan CSV publik *read-only* dengan **Keamanan Kolom (Column Allowlist)**, pengaturan baris header, pra-filter kata kunci, dan *lazy refresh*.
- **Antrean Pertanyaan Belum Terjawab**: Mencatat otomatis pertanyaan pelanggan yang belum bisa dijawab bot agar Owner dapat mengubahnya menjadi entri KB dalam satu klik.

### 3. Pembaca Berkas Multi-Format 5 Lapisan Aman (`v2.4.0`)
- Membaca file **PDF, DOCX, XLSX, CSV, TXT, dan gambar** secara aman melalui WhatsApp, Telegram, dan Mesi Copilot.
- Dilindungi 5 lapisan keamanan: verifikasi ekstensi/MIME/*magic bytes*, batas ketat ukuran dan halaman/baris, ekstraksi teks terisolasi, sanitasi anti-*prompt-injection*, serta isolasi tenant.

### 4. Pembukuan Double-Entry & Dokumen Keuangan Berversi
- Mesin akuntansi deterministik: jurnal umum (`jurnal_umum`), buku besar (`buku_besar`), buku kas (`buku_kas`), buku pembantu (`buku_pembantu`), neraca saldo (`neraca_saldo`), aset tetap (`buku_aset_tetap`), dan pencatatan pajak UMKM PP 55.
- **Seluruh angka keuangan dihitung secara deterministik oleh kode program—tidak pernah dikarang oleh AI.**
- Konfirmasi dua langkah Owner sebelum mutasi data, OCR bukti transaksi, riwayat versi dokumen, ekspor PDF/DOCX/XLSX, serta sinkronisasi Google Drive & Google Sheets.

### 5. Penjadwalan, Moderasi Grup, Pesan Sambutan & Follow-Up Proaktif
- **Penjadwalan Google Calendar**: Buat/edit/hapus jadwal, deteksi bentrok, pengingat otomatis, dan opsi booking pelanggan dengan persetujuan Owner.
- **Moderasi Grup & Pesan Sambutan (`v2.3.0`)**: Moderasi grup berbasis AI cerdas atau daftar kata ketat dengan sistem *strike*, plus pesan sambutan anggota baru grup WhatsApp/Telegram (*batching*, *cooldown*, dan variasi AI Pro opsional).
- **Mesin Follow-Up Proaktif**: Evaluator berbasis KB yang mendeteksi prospek potensial/terhenti dan menyusun draf tindak lanjut dengan skema persetujuan Owner.

### 6. Mesi Studio Copilot, MCP Server & Dashboard v2
- **Mesi Studio & Meseid MCP Server**: Copilot terintegrasi di web serta server MCP yang menyediakan kontrol Knowledge Base, persona, moderasi, aturan akses kanal, jam operasional, pilihan model AI, dan follow-up.
- **Dashboard Owner & Panel Admin v2 (`v2.1.0`–`v2.2.2`)**: Tema 3 mode khusus dashboard (Terang / Warm Obsidian Gelap / Sistem), pembaruan *real-time* via SSE, manajemen multi-provider AI (terenkripsi AES-256-GCM di PostgreSQL), dan pembayaran Midtrans (paket Gratis, Pro, serta top-up kredit).

---

## Arsitektur dan Alur Data

Meseid menggunakan arsitektur **Modular Monolith API + Bot Gateway Tipis** yang berjalan pada **5 container Docker terisolasi**:

| Container    | Stack                                       | Peran                                                                                   |
| ------------ | ------------------------------------------- | --------------------------------------------------------------------------------------- |
| **web**      | SvelteKit 5 (Static SPA) + Nginx Alpine     | Landing page, Dashboard Owner, Panel Admin, Mesi Studio & *reverse proxy* `/api/`       |
| **api**      | Bun 1 + Elysia.js                           | Logika bisnis, pipeline AI, akuntansi, dokumen, jadwal, MCP server & REST API           |
| **bot**      | Node.js 22 Slim + Hono + Baileys + grammY   | Gerbang kanal WhatsApp & Telegram tipis: *debounce*, indikator mengetik, kirim media    |
| **postgres** | PostgreSQL 16 Alpine                        | Penyimpanan relasional *multi-tenant* dengan Row-Level Security (role `meseid_app`)     |
| **redis**    | Redis 7 Alpine                              | Sinkronisasi sesi WhatsApp, cache *cooldown*, buffer *debounce*, & *distributed lock*   |

```text
WhatsApp (Baileys) ──┐
                     ├──> [ bot ] ──(jaringan internal Docker)──> [ api ] ──> [ postgres (RLS) ]
Telegram (grammY)  ──┘       │                                       │   └──> [ redis ]
                             └──────────────> [ redis ]              ├──> Multi-Provider AI (LLM / OCR)
                                                                     ├──> Google Workspace (Drive / Sheets / Calendar)
[ web ] (Nginx + SvelteKit 5 SPA) ──(/api/*)───────────────────────> └──> Payment Gateway Midtrans
```

### Prinsip Arsitektur Inti
- **Bot Gateway Tipis**: Seluruh otorisasi, idempotensi, kuota, orkestrasi AI, dan akuntansi terpusat di `api`. Sesi WhatsApp/Telegram terikat mutlak pada identitas tenant `owner_<owner_id>` (*fail-closed*; sesi fallback `"default"` dilarang keras).
- **Transaksi DB Non-Blocking**: Transaksi PostgreSQL tidak pernah dibiarkan terbuka saat memanggil HTTP eksternal, Google Workspace, maupun LLM.
- **File-Level SRP (`AGENTS.md`)**: Setiap aksi dan controller backend mematuhi prinsip *1 berkas = 1 fungsi operasi* dengan batas keras **maksimal 400 baris per berkas** di seluruh `apps/api`, `apps/bot`, dan `apps/web`.

---

## Tech Stack

| Lapisan                | Teknologi                                                         |
| ---------------------- | ----------------------------------------------------------------- |
| **Runtime & Web API**  | [Bun](https://bun.sh) (v1+), [Elysia.js](https://elysiajs.com)    |
| **Runtime & HTTP Bot** | [Node.js](https://nodejs.org) 22 Slim, [Hono](https://hono.dev)   |
| **Kanal Pesan**        | [Baileys](https://github.com/WhiskeySockets/Baileys) v7, [grammY](https://grammy.dev) |
| **Frontend & Styling** | [SvelteKit](https://kit.svelte.dev) 5, Svelte 5, Tailwind CSS v4  |
| **Reverse Proxy**      | [Nginx](https://nginx.org) Alpine                                 |
| **Database & Cache**   | [PostgreSQL](https://www.postgresql.org) 16 (RLS), [Redis](https://redis.io) 7 |
| **Parser Dokumen**     | `unpdf`, `pdf-lib`, `mammoth`, `exceljs`                          |
| **Integrasi**          | Google OAuth 2.0, Drive, Sheets, Picker, Calendar, Midtrans       |
| **Pengujian**          | `bun test`, `vitest`, `tsx --test` (`node:test`)                  |

---

## Struktur Folder

```text
meseid/
├── .github/workflows/        # CI Verification, Deploy Production, Rollback 1-Klik
├── apps/
│   ├── api/                  # Modular monolith API (Bun + Elysia)
│   │   ├── src/
│   │   │   ├── adapters/     # Multi-provider AI, Google Workspace, Midtrans
│   │   │   ├── config/       # Konfigurasi environment tervalidasi
│   │   │   ├── db/schema/    # Skema SQL dasar, kebijakan RLS, trigger & migrasi inkremental
│   │   │   ├── modules/      # admin, auth, billing, bot, chat, copilot, documents, finance, fx, mcp-server, owner, realtime
│   │   │   └── routes/       # Definisi rute & skema Elysia
│   │   └── tests/            # Unit & integration test suite
│   ├── bot/                  # Gateway WhatsApp & Telegram tipis (Node.js)
│   │   ├── src/
│   │   │   ├── common/       # Chat pacer, multi-bubble helper, optimasi gambar
│   │   │   ├── telegram/     # Router grammY, controller, pengirim multi-bubble
│   │   │   └── whatsapp/     # Sesi Baileys, auth Redis, event, dispatcher multi-bubble
│   │   └── tests/            # Unit test bot
│   └── web/                  # SvelteKit 5 SPA (Landing, Dashboard Owner, Panel Admin, Studio)
├── db/init/                  # Skrip inisialisasi PostgreSQL sekali jalan (opsional)
├── docs/                     # SRS, spesifikasi domain, traceability matrix & proposal fitur
├── AGENTS.md                 # Aturan baku arsitektur, UI, dan alur Git PR
├── VERSION                   # Tag rilis SemVer saat ini (v2.4.0)
├── docker-compose.yml        # Stack Docker 5 service (produksi & lokal)
└── .env.example              # Template variabel environment
```

---

## Instalasi & Menjalankan dengan Docker

### Prasyarat
- [Docker Engine](https://docs.docker.com/get-docker/) (v20+) dan [Docker Compose](https://docs.docker.com/compose/) (v2+)

### Langkah-langkah
1. Salin template konfigurasi dan isi secret yang diperlukan:
   ```bash
   cp .env.example .env
   ```
2. Build dan jalankan seluruh 5 container di background:
   ```bash
   docker compose up -d --build
   ```
3. Periksa status kesehatan container:
   ```bash
   docker compose ps
   ```
4. Verifikasi endpoint:
   ```bash
   # Web UI (default WEB_PORT=80, atau 8080 jika diatur di .env)
   curl -i http://localhost/

   # Kesehatan API lewat reverse proxy Nginx
   curl -i http://localhost/api/health

   # Kesehatan API langsung (khusus localhost)
   curl -i http://127.0.0.1:3000/health
   ```

### Daftar Service & Port Default

| Service      | Base Image                | Port Host / Internal                 | Batas Memori | Healthcheck              |
| ------------ | ------------------------- | ------------------------------------ | ------------ | ------------------------ |
| **web**      | Nginx Alpine              | `${WEB_PORT:-80}:80`                 | 64 MB        | Reverse proxy `/api/*`   |
| **api**      | Bun 1                     | `127.0.0.1:3000:3000`                | 512 MB       | `GET /health`            |
| **bot**      | Node.js 22 Slim           | `127.0.0.1:3001:3001` (API internal) | 512 MB       | `GET /health`            |
| **postgres** | PostgreSQL 16 Alpine      | `127.0.0.1:5432:5432`                | 512 MB       | `pg_isready`             |
| **redis**    | Redis 7 Alpine            | `127.0.0.1:6379:6379`                | 256 MB       | `redis-cli ping`         |

> **Peringatan:** Jangan pernah menjalankan `docker compose down -v` di server yang memiliki data aktif karena flag `-v` menghapus volume PostgreSQL, Redis, dan sesi WhatsApp secara permanen.

---

## Setup Lokal Manual (Non-Docker)

Jalankan PostgreSQL dan Redis via Docker, lalu jalankan masing-masing service secara lokal:

```bash
# 1. Jalankan infrastruktur dasar
docker compose up -d postgres redis

# 2. API (Bun)
cd apps/api
bun install
bun run db:migrate
bun run dev

# 3. Bot (Node.js 22+)
cd apps/bot
npm install
npm run dev

# 4. Web (SvelteKit 5)
cd apps/web
bun install
bun run dev
```

---

## Konfigurasi Environment

Lihat [.env.example](.env.example) untuk daftar lengkap variabel. Kelompok utama:

- **Umum & Database**: `NODE_ENV`, `ADMIN_EMAILS`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL`, `APP_DB_PASSWORD`, `APP_DATABASE_URL`, `REDIS_PASSWORD`, `REDIS_URL`.
- **Keamanan**: `SESSION_SECRET`, `ENCRYPTION_KEY` (64 karakter hex untuk AES-256-GCM), `INTERNAL_API_SECRET`.
- **Google Workspace**: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, plus opsional `GOOGLE_PICKER_API_KEY` & `GOOGLE_APP_ID` untuk Google Picker di Live Spreadsheet KB.
- **Pembayaran (Midtrans)**: `MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`, `MIDTRANS_SIGNATURE_KEY`, `MIDTRANS_IS_PRODUCTION`.
- **Telegram & WhatsApp**: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_MODE` (`polling` atau `webhook`), `TELEGRAM_WEBHOOK_URL`, `TELEGRAM_WEBHOOK_SECRET`, `WA_SESSION_PATH`.

> **API Key Provider AI**: Kunci OpenRouter, Gemini Direct, Groq, Qwen, Vercel AI Gateway serta preset model Gratis/Pro dikelola sepenuhnya melalui **Panel Admin → Provider & Model AI** (terenkripsi AES-256-GCM di PostgreSQL) dan tidak perlu disimpan di `.env`.

---

## Pengujian, CI/CD, dan Alur Rilis

### Menjalankan Pengujian Lokal

```bash
# Unit test API (Bun)
cd apps/api && bun test tests/unit/

# Unit test & build produksi Web (Vitest + Vite)
cd apps/web && bun run test && bun run build

# Unit test & build TypeScript Bot (Node.js)
cd apps/bot && npm test && npm run build
```

### Pull Request & Pipeline Produksi
Seluruh perubahan kode wajib melalui **Pull Request ke branch `main`** (push langsung ke `main` dilarang; lihat [AGENTS.md](AGENTS.md)):
1. **CI Verification (`.github/workflows/ci.yml`)**: Menjalankan `API Unit Tests`, `Web Tests & Production Build`, dan `Bot Tests & TypeScript Build` pada setiap PR.
2. **Deploy Production (`.github/workflows/deploy-prod.yml`)**: Berjalan otomatis setelah merge ke `main`; melakukan backup PostgreSQL, deploy service terkait, dan memverifikasi `/api/health`.
3. **Rollback 1-Klik (`.github/workflows/rollback-prod.yml`)**: Mengembalikan rilis ke tag SemVer (`VERSION`) sebelumnya kapan saja bila diperlukan.

---

## Keamanan dan Privasi

- **Multi-Tenant Row-Level Security (RLS)**: Query runtime berjalan menggunakan role terbatas `meseid_app` (`NOINHERIT`, `NOSUPERUSER`, `NOBYPASSRLS`) dengan isolasi ketat per `owner_id`.
- **Enkripsi Kredensial**: Token OAuth, kunci provider AI, dan kredensial sensitif dienkripsi saat disimpan dengan AES-256-GCM.
- **Pemisahan Peran Ketat**: Admin Sistem hanya melihat metadata operasional—tidak pernah melihat isi percakapan maupun dokumen keuangan; pelanggan tidak dapat mengakses data internal maupun alat pembukuan.
- **Kepatuhan Privasi Data (UU PDP No. 27/2022)**: Mendukung penuh fitur ekspor data (portabilitas) dan penghapusan akun mandiri oleh pemilik usaha.

---

## Penulis dan Lisensi

Dikembangkan dan dikelola oleh [**Enbee**](https://github.com/nplrahman922).

Berlisensi **GNU Affero General Public License v3.0** — lihat [LICENSE](LICENSE) untuk detail lengkapnya.

<div align="center">

© 2026 Meseid. All rights reserved.

</div>
