# Software Design Document (SDD) — Sistem AI Helper Bisnis (Meseid)

**for**

**Sistem AI Helper Bisnis (Meseid) dengan Kemampuan Dual Persona, Analisis Data Dokumen, Pembukuan SAK EMKM, dan Pembuatan Laporan Otomatis Berbasis WhatsApp dan Telegram**

**Version 2.0**

**Prepared by:** 11241071 - Naufal Rifqi Rahman  
**Standar Acuan:** IEEE Std 1016-2009 (SDD) & OMG UML 2.5.1 (ISO/IEC 19505)  
**Tanggal Pembaruan:** 1 Desember 2026  
**Dokumen Rujukan:** Software Requirements Specification (SRS) Meseid v2.0 (8 Modul, 42 Base Use Case, 76 FR, 23 NFR)

---

## Daftar Isi

- **Revision of History**
- **Abstrak**
- **Bab I — Pendahuluan**
  - 1.1. Tujuan Software Design Document
  - 1.2. Ruang Lingkup Software Design Document
- **Bab II — Rancangan Lingkungan Aplikasi**
  - 2.1. Lingkungan Perangkat Keras & Arsitektur Deployment
  - 2.2. Lingkungan Perangkat Lunak
  - 2.3. Basis Data & Penyimpanan Workspace (51 Tabel PostgreSQL + RLS 3-Role + 6 ERD)
- **Bab III — Perancangan Sistem (UML & Data Flow Diagram)**
  - 3.1. Class Diagram (6 Diagram Modular: `cls-00` s/d `cls-05`)
  - 3.2. Activity Diagram (42 Diagram pada 8 Modul SRS v2.0: `act-01` s/d `act-42`)
  - 3.3. Sequence Diagram (42 Diagram pada 8 Modul SRS v2.0: `seq-01` s/d `seq-42`)
  - 3.4. Data Flow Diagram (`DFD Level 0` & `DFD Level 1`)

---

## Revision of History

| Name | Date | Reason For Changes | Version |
| :--- | :--- | :--- | :---: |
| Naufal Rifqi Rahman | 25 September 2026 | Penyusunan awal SDD, spesifikasi lingkungan aplikasi, rancangan tabel awal, 33 Activity Diagram, 33 Sequence Diagram, serta DFD Level 0 dan Level 1 tahap perancangan awal. | 1.0 |
| Naufal Rifqi Rahman | 1 Desember 2026 | Penyelarasan penuh SDD terhadap **SRS v2.0** dan implementasi kode produksi Meseid: penghapusan referensi layanan email eksternal yang tidak digunakan di produksi; pembaruan arsitektur 5 container Docker (`web`, `api`, `bot`, `postgres`, `redis`) beserta Diagram Deployment; pemutakhiran Bab 2.3 dari 17 tabel rancangan awal menjadi **51 tabel riil PostgreSQL 16 + RLS 3-Role**, **6 ERD**, dan struktur **4 Workbook Google Sheets (15 tab) + Folder Arsip `05`**; penambahan **6 Class Diagram modular (`cls-00`–`cls-05`)** menggantikan bagian `TBD`; pembaruan penuh **42 Activity Diagram** dan **42 Sequence Diagram** berbasis kode produksi; serta perancangan ulang **DFD Level 0 & Level 1** agar selaras dengan 8 Modul SRS v2.0. | 2.0 |

---

## Abstrak

Dokumen *Software Design Document (SDD)* Versi 2.0 ini disusun sebagai pedoman teknis komprehensif dalam pengembangan, pengujian, dan pemeliharaan **Sistem AI Helper Bisnis (Meseid)**, yaitu platform *Software-as-a-Service (SaaS)* multi-tenant berbasis kecerdasan buatan yang membantu pelaku UMKM mengotomatisasi layanan pelanggan (*Admin Toko*), asistensi internal bisnis (*Asisten Bisnis*), penjadwalan dan booking dua arah, pencatatan pembukuan berstandar **SAK EMKM** (*double-entry*), serta pembuatan dokumen dan laporan otomatis melalui WhatsApp dan Telegram.

Pada sisi arsitektur perangkat lunak, sistem diorkestrasi menggunakan **5 container Docker** yang terisolasi: (1) backend API inti berbasis **Elysia.js** di atas runtime **Bun** dan **TypeScript**; (2) layanan *Bot Gateway* terpisah berbasis **Node.js + Hono** yang mengelola sesi **WhatsApp (Baileys v7)** dan **Telegram Bot API (grammY)** beserta pengendali ritme *ChatPacer*; (3) antarmuka dashboard web lintas platform berbasis **Svelte 5 / SvelteKit 3** yang disajikan melalui **Nginx**; (4) basis data relasional terpusat **PostgreSQL 16** berisi **51 tabel** dengan proteksi *Row-Level Security (RLS)* 3-role; serta (5) **Redis 7** sebagai penyimpanan sesi otentikasi Baileys, *distributed lock*, dan *cache*. Sistem terintegrasi secara aman dengan **Google APIs** (*OAuth 2.0 Incremental Scopes*, *Google Calendar API*, *Google Drive API `drive.file`*, dan *Google Sheets API*), **Multi-Provider AI Gateway (Pure DB)** untuk pemrosesan bahasa alami, *OCR Vision*, dan transkripsi audio, **Midtrans Payment Gateway** (*Snap* & *Webhook SHA-512*) untuk langganan Pro dan top-up Kredit USD FIFO, serta **FX Oracle** untuk sinkronisasi kurs USD/IDR berkala.

---

## Bab I — Pendahuluan

### 1.1. Tujuan Software Design Document

Dokumen *Software Design Document (SDD)* ini disusun untuk menerjemahkan seluruh kebutuhan fungsional (76 FR, 42 *Base Use Case*) dan kebutuhan non-fungsional (23 NFR) dari dokumen **SRS Meseid v2.0** menjadi rancangan arsitektur perangkat lunak, spesifikasi infrastruktur dan kontainerisasi, desain basis data relasional 51 tabel, pemodelan struktur kelas (*Class Diagram*), perilaku alur kerja (*Activity Diagram*), interaksi objek (*Sequence Diagram*), serta aliran data sistem (*Data Flow Diagram*). SDD ini menjadi acuan teknis utama bagi tim pengembang (*developer*), penguji (*QA Whitebox/Blackbox*), dan administrator sistem selama fase implementasi, integrasi, audit keamanan, dan pemeliharaan produksi.

### 1.2. Ruang Lingkup Software Design Document

Ruang lingkup dokumen SDD ini mencakup perancangan arsitektur layanan cloud SaaS multi-tenant Meseid yang terbagi ke dalam empat sisi terintegrasi:

1. **Sisi Backend API Inti (`apps/api`):** Menjelaskan rancangan server **Bun + Elysia.js** dengan pola arsitektur modular *Action-Based SRP* (10 modul domain), autentikasi Google OAuth 2.0 tanpa kata sandi, isolasi multi-tenant PostgreSQL RLS 3-role, pipeline percakapan AI *Dual Persona* + *Guardrail* + *Moderasi Anti-SARA*, 7 alat *Model Context Protocol (MCP)* akuntansi + 3 alat MCP dokumen, penjadwal latar belakang (*AI Model Sync 24 jam*, *Reminder Dispatcher 30 detik*, *FX Oracle Sync 2 jam*), serta *Server-Sent Events (SSE)* untuk Panel Admin 7 kanal.
2. **Sisi Bot Gateway (`apps/bot`):** Menjelaskan rancangan gerbang kanal tipis berbasis **Node.js + Hono** yang menjalankan **Baileys v7** (multi-tenant `owner_<owner_id>` tanpa sesi fallback `"default"`) dan **grammY** (*Telegram Bot API*), dilengkapi *ChatPacer* (*debouncing* pesan beruntun DM/Grup & indikator mengetik) serta sinkronisasi sesi ke **Redis 7**.
3. **Sisi Dashboard Web (`apps/web`):** Menjelaskan perancangan antarmuka web SPA berbasis **Svelte 5 / SvelteKit 3 + Tailwind CSS 4** yang disajikan melalui **Nginx** (*reverse proxy* `/api/*`), meliputi dashboard Owner (Beranda KPI, Kanal & Moderasi, Dual Persona & KB, Jam Operasional, Jadwal & Booking, Keuangan SAK EMKM, Dokumen Berversi, Paket & Kredit USD, serta Privasi UU PDP) dan Panel Admin Sistem 7 kanal (*metadata-only*).
4. **Sisi Integrasi Pihak Ketiga:** Mencakup **Google APIs** (*OAuth 2.0*, *Google Calendar API*, *Google Drive API `drive.file`*, *Google Sheets API*), **Multi-Provider AI Gateway Pure DB** (LLM, Vision OCR, Audio Transcriber), **Midtrans Payment Gateway** (*Snap Checkout* & *Webhook SHA-512*), serta **FX Oracle** (sumber kurs USD/IDR publik dengan proteksi anomali).

---

## Bab II — Rancangan Lingkungan Aplikasi

### 2.1. Lingkungan Perangkat Keras & Arsitektur Deployment

Sistem Meseid beroperasi sepenuhnya sebagai layanan cloud tanpa membutuhkan perangkat keras khusus di sisi pengguna akhir. Spesifikasi perangkat keras dan alokasi sumber daya kontainer produksi berdasarkan `docker-compose.yml` dirangkum pada tabel berikut:

| No | Perangkat Keras | Jenis Serta Fungsi |
| :-: | :--- | :--- |
| 1 | **Server Backend (Tahap Pengembangan / Pengujian)** | Laptop/Server uji (Intel Pentium Gold / setara, RAM 4 GB) menjalankan sistem operasi **Debian 12 (Bookworm)** dengan **Docker Engine & Docker Compose** yang mensimulasikan topologi produksi 5 container (total batas RAM 1.856 MB: `postgres` 512 MB, `redis` 256 MB, `api` 512 MB, `bot` 512 MB, `web` 64 MB). |
| 2 | **Server Backend (Tahap Produksi)** | VPS / layanan cloud Linux Debian 12 dengan kapasitas CPU, RAM, dan penyimpanan SSD yang dapat ditingkatkan (*vertical/horizontal scaling*) sesuai pertumbuhan jumlah Owner aktif tanpa mengubah logika aplikasi. |
| 3 | **Perangkat Owner Bisnis / Owner Pro** | Smartphone atau PC/laptop dengan aplikasi WhatsApp/Telegram untuk berinteraksi dengan bot Asisten Bisnis, serta peramban web modern (Chrome/Edge/Firefox/Safari) untuk mengakses dashboard pengelolaan bisnis. |
| 4 | **Perangkat Pembeli & Anggota Grup** | Smartphone atau PC dengan aplikasi WhatsApp atau Telegram untuk berinteraksi dengan bot *Admin Toko*, mengajukan booking 2-langkah, dan menerima pengingat jadwal. |
| 5 | **Perangkat Admin Sistem** | PC/laptop dengan peramban web modern untuk mengakses Panel Admin 7 kanal (*metadata-only*) guna memantau metrik platform, mengelola Provider/Preset AI, tarif/kuota/FX, kesehatan kanal, dan tata kelola akun. |
| 6 | **Jaringan** | Koneksi internet stabil di sisi server (HTTPS/TLS & WebSocket) untuk menjaga sesi WhatsApp (Baileys v7) dan Telegram Bot API tetap aktif, serta berkomunikasi dengan Google APIs, Multi-Provider AI Gateway, Midtrans, dan FX Oracle secara *real-time*. |

#### Alokasi 5 Container Produksi (`docker-compose.yml`)

| Container | Image / Runtime | Port Internal | Batas RAM | Volume & Persistensi |
| :--- | :--- | :---: | :---: | :--- |
| `web` | Nginx + SvelteKit 5 statis | `80` (publik) | `64 MB` | Aset statis build SPA + reverse proxy `/api/*` |
| `api` | Bun + Elysia.js | `3000` | `512 MB` | `./storage:/app/storage`, `./logs:/app/logs` |
| `bot` | Node.js + Hono + Baileys v7 + grammY | `3001` | `512 MB` | `meseid_prod_wa_session:/data/wa-session`, `./logs:/app/logs` |
| `postgres` | `postgres:16-alpine` | `5432` | `512 MB` | `meseid_prod_pgdata:/var/lib/postgresql/data` |
| `redis` | `redis:7-alpine` (AOF aktif) | `6379` | `256 MB` | `meseid_prod_redisdata:/data` |

#### Diagram Arsitektur Deployment & Kontainerisasi (`arch-01`)

![Arsitektur Deployment & Kontainerisasi Produksi Meseid](./architecture/png/arch-01-deployment-docker.png)

---

### 2.2. Lingkungan Perangkat Lunak

Rincian tumpukan perangkat lunak produksi yang digunakan pada seluruh komponen Meseid (terverifikasi terhadap `apps/api/package.json`, `apps/bot/package.json`, `apps/web/package.json`, dan `docker-compose.yml`):

| Kategori | Nama Perangkat Lunak & Pustaka Produksi |
| :--- | :--- |
| **Sistem Operasi** | Debian 12 (Bookworm) / Linux Alpine pada container server; lintas sistem operasi pada sisi klien melalui peramban modern |
| **Bahasa Pemrograman & Runtime** | **Bun** + **TypeScript** (`apps/api`); **Node.js** + **TypeScript** (`apps/bot`) |
| **Kerangka Kerja Backend API** | **Elysia.js** (REST API, SSE, middleware autentikasi & validasi skema) |
| **Kerangka Kerja Bot Gateway** | **Hono** (`@hono/node-server`), **Baileys v7** (`@whiskeysockets/baileys`), **grammY** (Telegram Bot API), **ioredis** |
| **UI Frontend & Reverse Proxy** | **Svelte 5**, **SvelteKit 3** (`adapter-static`), **Vite 8**, **Tailwind CSS 4**, **Nginx**, `qrcode` |
| **Pemrosesan Dokumen & Laporan** | `pdf-lib` (render PDF), `exceljs` (ekspor Excel 15 tab), `mammoth` (DOCX), `unpdf` (ekstraksi teks PDF) |
| **Basis Data & Cache** | **PostgreSQL 16** (`postgres` driver, Multi-Tenant **RLS 3-Role**), **Redis 7** (auth state Baileys, lock, cache, pub/sub) |
| **Integrasi AI** | **Multi-Provider AI Gateway (Pure DB)** — OpenAI-compatible, Vercel AI Gateway, OpenRouter, Groq, Gemini, Qwen, HuggingFace (LLM / VLM OCR / Audio) |
| **Integrasi Google** | **Google OAuth 2.0** (*Incremental Scopes*, *Never Downgrade Scopes*), **Google Calendar API**, **Google Drive API (`drive.file`)**, **Google Sheets API** |
| **Integrasi Pembayaran & Kurs** | **Midtrans** (*Snap Checkout* & *Webhook SHA-512 constant-time*), **FX Oracle** (agregasi 4 sumber publik USD/IDR) |
| **Kontainerisasi & Alat Bantu** | **Docker**, **Docker Compose**, **Git**, **PlantUML**, **Bun Test / Vitest** |

---

### 2.3. Basis Data & Penyimpanan Workspace

Sistem Meseid menggunakan **PostgreSQL 16** sebagai sumber kebenaran relasional utama berisi **51 tabel** yang dilindungi oleh **Row-Level Security (RLS) 3-Role**, dipadukan dengan **Google Drive / Google Sheets Workspace** milik masing-masing Owner Pro serta penyimpanan lokal terisolasi `/app/storage`.

#### 2.3.1. Kebijakan Isolasi Multi-Tenant PostgreSQL RLS 3-Role

1. **`meseid_owner_ctx`:** Memfilter seluruh query tabel tenant secara mutlak berdasarkan `current_setting('app.current_owner_id')` sehingga satu Owner tidak pernah dapat membaca atau memodifikasi data Owner lain.
2. **`meseid_admin_ctx`:** Memberikan akses *metadata-only* pada Panel Admin 7 kanal (agregasi KPI, status akun, telemetri token, provider/preset AI, log sistem, alert, dan audit log) tanpa akses ke konten percakapan privat, artikel KB, maupun rincian jurnal keuangan tenant.
3. **`meseid_system_ctx`:** Digunakan secara terbatas oleh worker internal, webhook Midtrans terverifikasi SHA-512, dan pengirim pengingat terjadwal (*reminder dispatcher*).

#### 2.3.2. Pemetaan 51 Tabel Produksi ke dalam 5 Domain ERD

| Domain ERD | Cakupan Fungsional | Daftar Tabel Riil PostgreSQL (Total 51 Tabel) |
| :--- | :--- | :--- |
| **Domain 1 (`erd-01`)** | Tenancy, Auth, Kanal Bot & Knowledge Base (9 tabel) | `users`, `owners`, `google_connections`, `channel_connections`, `bot_configs`, `knowledge_base`, `knowledge_base_media`, `channel_link_codes`, `channel_access_rules` |
| **Domain 2 (`erd-02`)** | Percakapan, Memori, Moderasi Anti-SARA & Admin Ops (10 tabel) | `inbound_messages`, `chat_logs`, `conversation_messages`, `unanswered_questions`, `moderation_lexicons`, `moderation_sender_strikes`, `moderation_violation_logs`, `system_logs`, `alerts`, `admin_audit_log` |
| **Domain 3 (`erd-03`)** | Penjadwalan, Booking 2-Langkah, Pengingat & Dokumen Berversi (5 tabel) | `schedules`, `bookings`, `reminders`, `documents`, `document_versions` |
| **Domain 4 (`erd-04`)** | Pembukuan Double-Entry SAK EMKM, Aset, OCR, Pajak & Sheets Sync (13 tabel) | `default_accounts_template`, `accounts`, `parties`, `jurnal_umum`, `jurnal_baris`, `buku_pembantu`, `pending_actions`, `fixed_assets`, `transaction_evidences`, `finance_sheet_bindings`, `finance_sheet_row_map`, `finance_tax_payments`, `audit_log` |
| **Domain 5 (`erd-05`)** | Billing, Paket, Kredit USD FIFO, FX Oracle & AI Gateway Pure DB (14 tabel) | `plans`, `plan_prices`, `topup_packages`, `subscriptions`, `payment_history`, `free_quota_policies`, `credit_wallets`, `credit_topup_lots`, `credit_ledger`, `fx_rates`, `ai_providers`, `ai_models`, `ai_model_presets`, `token_usage_logs` |

#### 2.3.3. Entity-Relationship Diagram (6 ERD Modular)

- **ERD-00 — Peta Keterkaitan Lintas 5 Domain Utama:**
  ![ERD-00 Overview Domain](./erd/png/erd-00-overview-domain.png)
- **ERD-01 — Domain Tenancy, Kanal Bot & Knowledge Base:**
  ![ERD-01 Tenancy Kanal KB](./erd/png/erd-01-tenancy-kanal-kb.png)
- **ERD-02 — Domain Percakapan, Moderasi Anti-SARA & Admin Ops:**
  ![ERD-02 Percakapan Moderasi Admin](./erd/png/erd-02-percakapan-moderasi-admin.png)
- **ERD-03 — Domain Penjadwalan, Booking & Dokumen Berversi:**
  ![ERD-03 Jadwal Booking Dokumen](./erd/png/erd-03-jadwal-booking-dokumen.png)
- **ERD-04 — Domain Keuangan SAK EMKM, Aset, Pajak & Google Sheets Sync:**
  ![ERD-04 Keuangan SAK EMKM](./erd/png/erd-04-keuangan-sak-emkm.png)
- **ERD-05 — Domain Billing, Kredit USD FIFO, FX Oracle & AI Gateway Pure DB:**
  ![ERD-05 Billing Kredit AI](./erd/png/erd-05-billing-kredit-ai.png)

#### 2.3.4. Penyimpanan Workspace Google Drive / Sheets & Storage Lokal

1. **Google Drive & Google Sheets Workspace (`drive.file` least-privilege, terverifikasi di `finance-blueprints.registry.ts`):**
   Ketika Owner Pro menginisialisasi workspace pembukuan tahun buku aktif (`UCD-KEU-01`), sistem membuat struktur 4 Workbook Google Sheets (total 15 tab SAK EMKM) dan 1 folder arsip pada Google Drive milik Owner:
   - **`01 - Kas & Transaksi Harian`** — Jurnal Umum, Buku Kas, dan Bukti Transaksi/OCR.
   - **`02 - Utang, Piutang & Aset`** — Buku Pembantu Piutang, Utang Usaha, Aging, dan Daftar Aset Tetap + Penyusutan.
   - **`03 - Laporan Keuangan`** — Buku Besar, Neraca Saldo, Laba Rugi, Neraca, dan Analisis Rasio Keuangan.
   - **`04 - Pajak & Helper SPT`** — Rekap Omzet Bulanan, Perhitungan PPh Final UMKM 0,5% (ambang Rp500 juta), Status NTPN, dan Helper SPT Tahunan.
   - **`05 - Arsip Ekspor Laporan`** — Folder arsip untuk berkas hasil ekspor laporan keuangan PDF/Excel dan salinan dokumen bisnis berversi.
2. **Penyimpanan Lokal Terisolasi (`/app/storage` & `/app/logs`):**
   Menyimpan berkas biner lampiran foto Knowledge Base (maks. 3 foto/artikel, JPG/PNG/WEBP ≤ 5 MB) serta snapshot biner revisi Dokumen Umum/Kwitansi (PDF/DOCX) yang terikat pada `owner_id` dan dihapus otomatis secara tuntas saat penghapusan akun permanen UU PDP (`UCD-AUT-05`).

---

## Bab III — Perancangan Sistem (UML & Data Flow Diagram)

### 3.1. Class Diagram

Struktur kelas sistem Meseid dirancang secara modular ke dalam **6 Class Diagram** (`cls-00` s/d `cls-05`) yang merepresentasikan lapisan *Boundary*, *Controller*, *Service/Action*, *Adapter*, dan *Entity* sesuai implementasi nyata kode produksi:

- **CLS-00 — Peta Arsitektur Layer & Integrasi 8 Modul:**
  ![CLS-00 Arsitektur Modul Overview](./class/png/cls-00-arsitektur-modul-overview.png)
- **CLS-01 — Domain 1: Tenancy, Autentikasi, Kanal Bot & Knowledge Base:**
  ![CLS-01 Tenancy Kanal KB](./class/png/cls-01-tenancy-kanal-kb.png)
- **CLS-02 — Domain 2: Pipeline Chat AI, Moderasi Anti-SARA & Admin 7 Kanal:**
  ![CLS-02 Percakapan Moderasi Admin](./class/png/cls-02-percakapan-moderasi-admin.png)
- **CLS-03 — Domain 3: Penjadwalan, Booking & Dokumen Berversi:**
  ![CLS-03 Jadwal Booking Dokumen](./class/png/cls-03-jadwal-booking-dokumen.png)
- **CLS-04 — Domain 4: Pembukuan SAK EMKM, MCP & Google Sheets Sync:**
  ![CLS-04 Keuangan SAK EMKM](./class/png/cls-04-keuangan-sak-emkm.png)
- **CLS-05 — Domain 5: Billing, Kredit USD FIFO, FX Oracle & AI Gateway Pure DB:**
  ![CLS-05 Billing Kredit AI](./class/png/cls-05-billing-kredit-ai.png)

---

### 3.2. Activity Diagram

Seluruh **42 Activity Diagram** (`act-01` s/d `act-42`) disusun 1:1 dengan 42 *Base Use Case* pada **SRS Meseid v2.0**, menggunakan swimlane berbingkai tabel tertutup level bisnis (aktor pengguna, `Sistem Meseid`, dan layanan eksternal terkait), simbol keputusan belah ketupat kosong dengan *guard expression* `[...]`, serta bar sinkronisasi *Fork & Join* pada proses paralel nyata (`act-04`, `act-05`, `act-25`, `act-33`).

#### Modul 1 — Autentikasi, Onboarding & Privasi UU PDP (`UCD-AUT-01` – `UCD-AUT-05`)
- **UCD-AUT-01 — Login dengan Akun Google:** ![act-01](./activity/png/act-01-aut-01-login-google.png)
- **UCD-AUT-02 — Logout Sesi Web:** ![act-02](./activity/png/act-02-aut-02-logout-sesi.png)
- **UCD-AUT-03 — Menyelesaikan Onboarding Usaha Baru:** ![act-03](./activity/png/act-03-aut-03-onboarding-usaha.png)
- **UCD-AUT-04 — Mengekspor Arsip Data Pribadi (.zip):** ![act-04](./activity/png/act-04-aut-04-ekspor-data-pdp.png)
- **UCD-AUT-05 — Menghapus Akun Permanen (UU PDP):** ![act-05](./activity/png/act-05-aut-05-hapus-akun-pdp.png)

#### Modul 2 — Konfigurasi Kanal Bot, Dual Persona & Knowledge Base (`UCD-KNF-01` – `UCD-KNF-08`)
- **UCD-KNF-01 — Menautkan & Memutus Bot WhatsApp (QR):** ![act-06](./activity/png/act-06-knf-01-tautan-bot-wa.png)
- **UCD-KNF-02 — Mengonfigurasi Grup WA & Aturan Moderasi Anti-SARA:** ![act-07](./activity/png/act-07-knf-02-konfigurasi-grup-wa.png)
- **UCD-KNF-03 — Menautkan Bot Telegram & Verifikasi OTP Owner:** ![act-08](./activity/png/act-08-knf-03-tautan-bot-telegram.png)
- **UCD-KNF-04 — Mengatur Hak Akses Kontak (Whitelist/Blacklist):** ![act-09](./activity/png/act-09-knf-04-hak-akses-kontak.png)
- **UCD-KNF-05 — Mengelola Knowledge Base (Publik/Internal & Foto):** ![act-10](./activity/png/act-10-knf-05-kelola-knowledge-base.png)
- **UCD-KNF-06 — Mengatur Jam Operasional & Hari Libur:** ![act-11](./activity/png/act-11-knf-06-jam-operasional.png)
- **UCD-KNF-07 — Mengonfigurasi Dual Persona & Preset Model Free:** ![act-12](./activity/png/act-12-knf-07-dual-persona-free.png)
- **UCD-KNF-08 — Memilih Preset Model AI & Multimodal (Pro):** ![act-13](./activity/png/act-13-knf-08-preset-model-pro.png)

#### Modul 3 — Percakapan AI Multimodal, Guardrail & Moderasi Grup (`UCD-CHT-01` – `UCD-CHT-03`)
- **UCD-CHT-01 — Bertanya Produk & Info Toko (Admin Toko / KB Publik):** ![act-14](./activity/png/act-14-cht-01-bertanya-produk-admin-toko.png)
- **UCD-CHT-02 — Berinteraksi dengan Bot di Grup Aktif:** ![act-15](./activity/png/act-15-cht-02-interaksi-grup-anti-sara.png)
- **UCD-CHT-03 — Berkonsultasi Asisten Bisnis (KB Internal & Web Search):** ![act-16](./activity/png/act-16-cht-03-konsultasi-asisten-bisnis.png)

#### Modul 4 — Penjadwalan Google Calendar, Booking & Pengingat (`UCD-JDW-01` – `UCD-JDW-07`)
- **UCD-JDW-01 — Menghubungkan Google Calendar (OAuth):** ![act-17](./activity/png/act-17-jdw-01-hubungkan-google-calendar.png)
- **UCD-JDW-02 — Membaca & Menyinkronkan Jadwal 2-Arah:** ![act-18](./activity/png/act-18-jdw-02-baca-sinkron-jadwal.png)
- **UCD-JDW-03 — Membuat Jadwal (Tunggal & Batch via Web/Chat):** ![act-19](./activity/png/act-19-jdw-03-buat-jadwal-tunggal-batch.png)
- **UCD-JDW-04 — Mengedit & Menghapus Jadwal:** ![act-20](./activity/png/act-20-jdw-04-edit-hapus-jadwal.png)
- **UCD-JDW-05 — Mengatur Saklar & Merespons Booking Pelanggan:** ![act-21](./activity/png/act-21-jdw-05-saklar-respons-booking.png)
- **UCD-JDW-06 — Mengajukan Booking Janji Temu (2-Langkah):** ![act-22](./activity/png/act-22-jdw-06-pengajuan-booking-pelanggan.png)
- **UCD-JDW-07 — Mengirim Pengingat Jadwal Otomatis:** ![act-23](./activity/png/act-23-jdw-07-pengingat-jadwal-otomatis.png)

#### Modul 5 — Pembukuan Akuntansi SAK EMKM & Google Sheets (`UCD-KEU-01` – `UCD-KEU-05`)
- **UCD-KEU-01 — Menghubungkan & Inisialisasi Workspace Sheets (01-05) (Pro):** ![act-24](./activity/png/act-24-keu-01-inisialisasi-workspace-sheets.png)
- **UCD-KEU-02 — Mencatat Transaksi Keuangan Double-Entry (Web/Chat) (Pro):** ![act-25](./activity/png/act-25-keu-02-catat-transaksi-double-entry.png)
- **UCD-KEU-03 — Mengubah & Membatalkan Transaksi (Jurnal Pembalik) (Pro):** ![act-26](./activity/png/act-26-keu-03-ubah-batal-jurnal-pembalik.png)
- **UCD-KEU-04 — Melihat & Menganalisis Laporan Keuangan & Pajak (Pro):** ![act-27](./activity/png/act-27-keu-04-laporan-keuangan-pajak.png)
- **UCD-KEU-05 — Mengekspor Laporan Keuangan (PDF 4 Skala & Excel 15 Tab) (Pro):** ![act-28](./activity/png/act-28-keu-05-ekspor-laporan-pdf-excel.png)

#### Modul 6 — Pembuatan Dokumen Bisnis, Kwitansi & Arsip Berversi (`UCD-DOK-01` – `UCD-DOK-04`)
- **UCD-DOK-01 — Membuat Kwitansi & Surat Bisnis dari Template (AI/Web) (Pro):** ![act-29](./activity/png/act-29-dok-01-buat-kwitansi-surat-bisnis.png)
- **UCD-DOK-02 — Menyunting Field Isi Dokumen Bisnis (Pro):** ![act-30](./activity/png/act-30-dok-02-sunting-field-dokumen.png)
- **UCD-DOK-03 — Mengembalikan Versi Dokumen Sebelumnya (Revert) (Pro):** ![act-31](./activity/png/act-31-dok-03-kembalikan-versi-dokumen.png)
- **UCD-DOK-04 — Mencari & Mengunduh Riwayat Arsip Dokumen Berversi (Pro):** ![act-32](./activity/png/act-32-dok-04-cari-unduh-arsip-dokumen.png)

#### Modul 7 — Dashboard Beranda, Langganan Pro & Kredit USD (`UCD-BIL-01` – `UCD-BIL-04`)
- **UCD-BIL-01 — Melihat Ringkasan KPI Beranda:** ![act-33](./activity/png/act-33-bil-01-ringkasan-kpi-beranda.png)
- **UCD-BIL-02 — Memantau Paket, Kuota/Saldo USD & Riwayat Bayar:** ![act-34](./activity/png/act-34-bil-02-pantau-paket-saldo-riwayat.png)
- **UCD-BIL-03 — Berlangganan Paket Pro (Saldo / Unlimited):** ![act-35](./activity/png/act-35-bil-03-langganan-paket-pro.png)
- **UCD-BIL-04 — Melakukan Top-Up Kredit USD Tambahan (Pro):** ![act-36](./activity/png/act-36-bil-04-topup-kredit-usd-pro.png)

#### Modul 8 — Panel Admin Sistem 7 Kanal & Tata Kelola (`UCD-ADM-01` – `UCD-ADM-06`)
- **UCD-ADM-01 — Melihat Ringkasan KPI & Daftar Owner (Kanal 1-2):** ![act-37](./activity/png/act-37-adm-01-kpi-daftar-owner-admin.png)
- **UCD-ADM-02 — Memantau Telemetri Token & Biaya USD/IDR (Kanal 3):** ![act-38](./activity/png/act-38-adm-02-telemetri-token-biaya-usd.png)
- **UCD-ADM-03 — Mengelola Provider, Preset AI & Leksikon (Kanal 4):** ![act-39](./activity/png/act-39-adm-03-kelola-provider-preset-leksikon.png)
- **UCD-ADM-04 — Mengelola Tarif Paket, Kuota Gratis & Kurs FX (Kanal 5):** ![act-40](./activity/png/act-40-adm-04-kelola-tarif-kuota-fx.png)
- **UCD-ADM-05 — Memantau Kesehatan Kanal, Log Error & Reset (Kanal 6):** ![act-41](./activity/png/act-41-adm-05-kesehatan-kanal-log-alert.png)
- **UCD-ADM-06 — Menangguhkan & Memulihkan Akun Owner (Kanal 7):** ![act-42](./activity/png/act-42-adm-06-tangguhkan-pulihkan-owner.png)

---

### 3.3. Sequence Diagram

Seluruh **42 Sequence Diagram** (`seq-01` s/d `seq-42`) disusun 1:1 dengan 42 *Base Use Case* pada **SRS Meseid v2.0** mengikuti standar UML 2.5.1 (*Boundary–Control–Entity* bergaris bawah, bingkai `sd UCD-...`, *activation bar* seimbang, pesan panggilan sinkron/asinkron, balasan putus-putus, serta *interaction frames* `alt`, `opt`, `break`, `loop`):

#### Modul 1 — Autentikasi, Onboarding & Privasi UU PDP (`UCD-AUT-01` – `UCD-AUT-05`)
- **UCD-AUT-01 — Login dengan Akun Google:** ![seq-01](./sequence/png/seq-01-aut-01-login-google.png)
- **UCD-AUT-02 — Logout Sesi Web:** ![seq-02](./sequence/png/seq-02-aut-02-logout-sesi.png)
- **UCD-AUT-03 — Menyelesaikan Onboarding Usaha Baru:** ![seq-03](./sequence/png/seq-03-aut-03-onboarding-usaha.png)
- **UCD-AUT-04 — Mengekspor Arsip Data Pribadi (.zip):** ![seq-04](./sequence/png/seq-04-aut-04-ekspor-data-pdp.png)
- **UCD-AUT-05 — Menghapus Akun Permanen (UU PDP):** ![seq-05](./sequence/png/seq-05-aut-05-hapus-akun-pdp.png)

#### Modul 2 — Konfigurasi Kanal Bot, Dual Persona & Knowledge Base (`UCD-KNF-01` – `UCD-KNF-08`)
- **UCD-KNF-01 — Menautkan & Memutus Bot WhatsApp (QR):** ![seq-06](./sequence/png/seq-06-knf-01-tautan-bot-wa.png)
- **UCD-KNF-02 — Mengonfigurasi Grup WA & Aturan Moderasi Anti-SARA:** ![seq-07](./sequence/png/seq-07-knf-02-konfigurasi-grup-wa.png)
- **UCD-KNF-03 — Menautkan Bot Telegram & Verifikasi OTP Owner:** ![seq-08](./sequence/png/seq-08-knf-03-tautan-bot-telegram.png)
- **UCD-KNF-04 — Mengatur Hak Akses Kontak (Whitelist/Blacklist):** ![seq-09](./sequence/png/seq-09-knf-04-hak-akses-kontak.png)
- **UCD-KNF-05 — Mengelola Knowledge Base (Publik/Internal & Foto):** ![seq-10](./sequence/png/seq-10-knf-05-kelola-knowledge-base.png)
- **UCD-KNF-06 — Mengatur Jam Operasional & Hari Libur:** ![seq-11](./sequence/png/seq-11-knf-06-jam-operasional.png)
- **UCD-KNF-07 — Mengonfigurasi Dual Persona & Preset Model Free:** ![seq-12](./sequence/png/seq-12-knf-07-dual-persona-free.png)
- **UCD-KNF-08 — Memilih Preset Model AI & Multimodal (Pro):** ![seq-13](./sequence/png/seq-13-knf-08-preset-model-pro.png)

#### Modul 3 — Percakapan AI Multimodal, Guardrail & Moderasi Grup (`UCD-CHT-01` – `UCD-CHT-03`)
- **UCD-CHT-01 — Bertanya Produk & Info Toko (Admin Toko / KB Publik):** ![seq-14](./sequence/png/seq-14-cht-01-bertanya-produk-admin-toko.png)
- **UCD-CHT-02 — Berinteraksi dengan Bot di Grup Aktif:** ![seq-15](./sequence/png/seq-15-cht-02-interaksi-grup-anti-sara.png)
- **UCD-CHT-03 — Berkonsultasi Asisten Bisnis (KB Internal & Web Search):** ![seq-16](./sequence/png/seq-16-cht-03-konsultasi-asisten-bisnis.png)

#### Modul 4 — Penjadwalan Google Calendar, Booking & Pengingat (`UCD-JDW-01` – `UCD-JDW-07`)
- **UCD-JDW-01 — Menghubungkan Google Calendar (OAuth):** ![seq-17](./sequence/png/seq-17-jdw-01-hubungkan-google-calendar.png)
- **UCD-JDW-02 — Membaca & Menyinkronkan Jadwal 2-Arah:** ![seq-18](./sequence/png/seq-18-jdw-02-baca-sinkron-jadwal.png)
- **UCD-JDW-03 — Membuat Jadwal (Tunggal & Batch via Web/Chat):** ![seq-19](./sequence/png/seq-19-jdw-03-buat-jadwal-tunggal-batch.png)
- **UCD-JDW-04 — Mengedit & Menghapus Jadwal:** ![seq-20](./sequence/png/seq-20-jdw-04-edit-hapus-jadwal.png)
- **UCD-JDW-05 — Mengatur Saklar & Merespons Booking Pelanggan:** ![seq-21](./sequence/png/seq-21-jdw-05-saklar-respons-booking.png)
- **UCD-JDW-06 — Mengajukan Booking Janji Temu (2-Langkah):** ![seq-22](./sequence/png/seq-22-jdw-06-pengajuan-booking-pelanggan.png)
- **UCD-JDW-07 — Mengirim Pengingat Jadwal Otomatis:** ![seq-23](./sequence/png/seq-23-jdw-07-pengingat-jadwal-otomatis.png)

#### Modul 5 — Pembukuan Akuntansi SAK EMKM & Google Sheets (`UCD-KEU-01` – `UCD-KEU-05`)
- **UCD-KEU-01 — Menghubungkan & Inisialisasi Workspace Sheets (01-05) (Pro):** ![seq-24](./sequence/png/seq-24-keu-01-inisialisasi-workspace-sheets.png)
- **UCD-KEU-02 — Mencatat Transaksi Keuangan Double-Entry (Web/Chat) (Pro):** ![seq-25](./sequence/png/seq-25-keu-02-catat-transaksi-double-entry.png)
- **UCD-KEU-03 — Mengubah & Membatalkan Transaksi (Jurnal Pembalik) (Pro):** ![seq-26](./sequence/png/seq-26-keu-03-ubah-batal-jurnal-pembalik.png)
- **UCD-KEU-04 — Melihat & Menganalisis Laporan Keuangan & Pajak (Pro):** ![seq-27](./sequence/png/seq-27-keu-04-laporan-keuangan-pajak.png)
- **UCD-KEU-05 — Mengekspor Laporan Keuangan (PDF 4 Skala & Excel 15 Tab) (Pro):** ![seq-28](./sequence/png/seq-28-keu-05-ekspor-laporan-pdf-excel.png)

#### Modul 6 — Pembuatan Dokumen Bisnis, Kwitansi & Arsip Berversi (`UCD-DOK-01` – `UCD-DOK-04`)
- **UCD-DOK-01 — Membuat Kwitansi & Surat Bisnis dari Template (AI/Web) (Pro):** ![seq-29](./sequence/png/seq-29-dok-01-buat-kwitansi-surat-bisnis.png)
- **UCD-DOK-02 — Menyunting Field Isi Dokumen Bisnis (Pro):** ![seq-30](./sequence/png/seq-30-dok-02-sunting-field-dokumen.png)
- **UCD-DOK-03 — Mengembalikan Versi Dokumen Sebelumnya (Revert) (Pro):** ![seq-31](./sequence/png/seq-31-dok-03-kembalikan-versi-dokumen.png)
- **UCD-DOK-04 — Mencari & Mengunduh Riwayat Arsip Dokumen Berversi (Pro):** ![seq-32](./sequence/png/seq-32-dok-04-cari-unduh-arsip-dokumen.png)

#### Modul 7 — Dashboard Beranda, Langganan Pro & Kredit USD (`UCD-BIL-01` – `UCD-BIL-04`)
- **UCD-BIL-01 — Melihat Ringkasan KPI Beranda:** ![seq-33](./sequence/png/seq-33-bil-01-ringkasan-kpi-beranda.png)
- **UCD-BIL-02 — Memantau Paket, Kuota/Saldo USD & Riwayat Bayar:** ![seq-34](./sequence/png/seq-34-bil-02-pantau-paket-saldo-riwayat.png)
- **UCD-BIL-03 — Berlangganan Paket Pro (Saldo / Unlimited):** ![seq-35](./sequence/png/seq-35-bil-03-langganan-paket-pro.png)
- **UCD-BIL-04 — Melakukan Top-Up Kredit USD Tambahan (Pro):** ![seq-36](./sequence/png/seq-36-bil-04-topup-kredit-usd-pro.png)

#### Modul 8 — Panel Admin Sistem 7 Kanal & Tata Kelola (`UCD-ADM-01` – `UCD-ADM-06`)
- **UCD-ADM-01 — Melihat Ringkasan KPI & Daftar Owner (Kanal 1-2):** ![seq-37](./sequence/png/seq-37-adm-01-kpi-daftar-owner-admin.png)
- **UCD-ADM-02 — Memantau Telemetri Token & Biaya USD/IDR (Kanal 3):** ![seq-38](./sequence/png/seq-38-adm-02-telemetri-token-biaya-usd.png)
- **UCD-ADM-03 — Mengelola Provider, Preset AI & Leksikon (Kanal 4):** ![seq-39](./sequence/png/seq-39-adm-03-kelola-provider-preset-leksikon.png)
- **UCD-ADM-04 — Mengelola Tarif Paket, Kuota Gratis & Kurs FX (Kanal 5):** ![seq-40](./sequence/png/seq-40-adm-04-kelola-tarif-kuota-fx.png)
- **UCD-ADM-05 — Memantau Kesehatan Kanal, Log Error & Reset (Kanal 6):** ![seq-41](./sequence/png/seq-41-adm-05-kesehatan-kanal-log-alert.png)
- **UCD-ADM-06 — Menangguhkan & Memulihkan Akun Owner (Kanal 7):** ![seq-42](./sequence/png/seq-42-adm-06-tangguhkan-pulihkan-owner.png)

---

### 3.4. Data Flow Diagram (DFD)

#### 3.4.1. DFD Level 0 (Context Diagram)

Menggambarkan batas sistem tunggal (`0 — Sistem AI Helper Bisnis Meseid`) beserta aliran data masuk dan keluar terhadap **4 kelompok aktor pengguna** (`Owner Bisnis / Owner Pro`, `Pembeli`, `Anggota Grup`, `Admin Sistem`) dan **6 layanan pihak ketiga riil** (`WhatsApp Web / Baileys v7`, `Telegram Bot API`, `Google APIs (OAuth, Calendar, Drive, Sheets)`, `AI Provider`, `Midtrans Payment Gateway`, `FX Oracle`):

![DFD Level 0 Context Diagram](./dfd/png/dfd-00-context-diagram.png)

#### 3.4.2. DFD Level 1 (8 Modul Fungsional SRS v2.0)

Menguraikan proses utama menjadi **8 proses fungsional** (`1.0` s/d `8.0`) yang berkorespondensi langsung dengan **8 Modul SRS v2.0** dan terhubung ke **8 Data Store (`D1`–`D8`)** berbasis PostgreSQL 16 RLS, Redis 7, dan Storage lokal:

![DFD Level 1 Sistem Meseid](./dfd/png/dfd-01-level-1-sistem-meseid.png)

| Kode | Proses / Data Store | Cakupan Utama |
| :-: | :--- | :--- |
| `1.0` / `D1` | Autentikasi SSO, Onboarding & UU PDP | `users`, `owners`, `google_connections` |
| `2.0` / `D2` | Konfigurasi Kanal, Dual Persona & KB | `channel_connections`, `bot_configs`, `knowledge_base`, `knowledge_base_media`, `channel_link_codes`, `channel_access_rules`, Redis Auth State |
| `3.0` / `D3` | Percakapan Multimodal, Guardrail & Anti-SARA | `inbound_messages`, `chat_logs`, `conversation_messages`, `unanswered_questions`, `moderation_lexicons`, `moderation_sender_strikes`, `moderation_violation_logs` |
| `4.0` / `D4` | Penjadwalan, Booking & Pengingat Otomatis | `schedules`, `bookings`, `reminders` |
| `5.0` / `D5` | Pembukuan SAK EMKM, MCP & Sheets Sync | `default_accounts_template`, `accounts`, `parties`, `jurnal_umum`, `jurnal_baris`, `buku_pembantu`, `pending_actions`, `fixed_assets`, `transaction_evidences`, `finance_sheet_bindings`, `finance_sheet_row_map`, `finance_tax_payments`, `audit_log` |
| `6.0` / `D6` | Dokumen Bisnis & Kwitansi Berversi | `documents`, `document_versions`, `/app/storage` |
| `7.0` / `D7` | Billing, Kredit USD FIFO & Midtrans | `plans`, `plan_prices`, `topup_packages`, `subscriptions`, `payment_history`, `free_quota_policies`, `credit_wallets`, `credit_topup_lots`, `credit_ledger`, `fx_rates` |
| `8.0` / `D8` | Panel Admin 7 Kanal & Tata Kelola | `ai_providers`, `ai_models`, `ai_model_presets`, `token_usage_logs`, `system_logs`, `alerts`, `admin_audit_log` |
