# Software Requirements Specification (SRS) — Sistem AI Helper Bisnis (Meseid)

**for**

**Sistem AI Helper Bisnis (Meseid) dengan Kemampuan Dual Persona, Analisis Data Dokumen, Pembukuan SAK EMKM, dan Pembuatan Laporan Otomatis Berbasis WhatsApp dan Telegram**

**Version 2.0**

**Prepared by:** 11241071 - Naufal Rifqi Rahman  
**Standar Acuan:** IEEE Std 830-1998 & ISO/IEC/IEEE 29148  
**Tanggal Pembaruan:** 30 November 2026  
**Cakupan Terrekonsiliasi:** 76 Functional Requirements (`FR-01.1` s/d `FR-14.6`), 23 Non-Functional Requirements (`NFR-SEC-01` s/d `NFR-OBS-01`), 51 Tabel PostgreSQL + RLS 3-Role, 150 Endpoint REST, 144+ Suite Whitebox, dan 74 Skenario Blackbox (`BB-01` s/d `BB-14`).

---

## Table of Content

1. Pendahuluan
   - 1.1 Tujuan Penulisan Dokumen
   - 1.2 Audiens yang Dituju dan Pembaca yang Disarankan
   - 1.3 Batasan Produk
   - 1.4 Definisi dan Istilah
   - 1.5 Referensi
2. Deskripsi Keseluruhan
   - 2.1 Fungsi Produk
   - 2.2 Penggolongan Karakteristik Pengguna dan Aktor Sistem
   - 2.3 Lingkungan Operasi
   - 2.4 Batasan Desain dan Implementasi
3. Spesifikasi Kebutuhan Fungsional, Use Case Diagram, dan Use Case Description
   - 3.1 Functional Requirements (8 Modul — 76 Kebutuhan Terukur)
   - 3.2 Use Case Diagram (8 Modul Sistem dengan Actor Inheritance)
   - 3.3 Use Case Description (UCD)
4. Non-Functional Requirements (23 Kebutuhan Non-Fungsional)

---

## Revision of History

| Name | Date | Reason For Changes | Version |
| --- | --- | --- | --- |
| Naufal Rifqi Rahman | 25 September 2026 | Penyusunan awal SRS, pemetaan kebutuhan fungsional, Use Case Diagram, Use Case Description, dan NFR tahap perancangan. | 1.0 |
| Naufal Rifqi Rahman | 30 November 2026 | Penyelarasan penuh terhadap arsitektur produksi Meseid menjadi 8 modul terpisah tanpa tumpang tindih (memisahkan Pembukuan Akuntansi SAK EMKM dari Pembuatan Dokumen Bisnis, Kwitansi & Arsip Berversi), penerapan Actor Inheritance langsung pada tiap Use Case Diagram, perbaikan relasi include/extend dan aktor primer/sekunder, pembaruan stack produksi (ElysiaJS, Hono, Baileys v7, Grammy, Redis, PostgreSQL RLS, Multi-Provider AI Gateway Pure DB, Midtrans Kredit USD & FX Oracle), serta penambahan Dual Persona, Moderasi Grup Anti-SARA, UU PDP, dan Panel Admin 7 Kanal. | 2.0 |

---

## 1. Pendahuluan

### 1.1 Tujuan Penulisan Dokumen

Dokumen *Software Requirements Specification (SRS)* Versi 2.0 ini bertujuan untuk mendefinisikan secara spesifik, terstruktur, terukur, dan komprehensif seluruh kebutuhan fungsional serta non-fungsional dari perangkat lunak **Sistem AI Helper Bisnis (Meseid)**. Dokumen ini menjadi acuan utama dan dasar kesepakatan bagi tim pengembang, Admin Sistem, Owner atau Client, serta pemangku kepentingan selama fase perancangan, implementasi, pengujian (*Whitebox* dan *Blackbox*), hingga pemeliharaan sistem di lingkungan produksi.

### 1.2 Audiens yang Dituju dan Pembaca yang Disarankan

Dokumen ini ditujukan kepada beberapa pihak yang terlibat dalam siklus pengembangan dan operasional sistem AI Helper Bisnis Meseid. Audiens yang dituju dan disarankan antara lain:

- **Tim Pengembang**, sebagai pedoman dan panduan teknis utama dalam membangun serta memelihara logika bisnis pada backend API, gateway bot, antarmuka dashboard web, serta integrasi WhatsApp (Baileys), Telegram Bot API (Grammy), Google API (OAuth 2.0, Calendar, Drive, Sheets), Multi-Provider AI Gateway, Midtrans Payment Gateway, dan FX Oracle.
- **Admin Sistem**, untuk memahami cakupan operasional pada tujuh kanal Panel Admin yang bersifat *metadata-only*, batasan privasi tenant, pengelolaan provider/preset AI secara dinamis (*Pure DB*), pengaturan tarif paket/FX, serta tata kelola penangguhan akun Owner.
- **Owner atau Client**, sebagai acuan validasi cakupan fitur asisten AI *Dual Persona*, layanan pelanggan otomatis, penjadwalan dua arah, pembukuan akuntansi SAK EMKM, pembuatan dokumen/kwitansi otomatis, serta pemenuhan hak privasi data pribadi (UU PDP).

### 1.3 Batasan Produk

Sistem Meseid dibatasi pada penyediaan platform asisten bisnis berbasis kecerdasan buatan (*AI*) yang beroperasi sebagai layanan cloud **SaaS multi-tenant**, tanpa melibatkan perangkat keras fisik khusus di sisi pengguna. Ruang lingkup sistem mencakup penerimaan dan pemrosesan pesan multimodal (teks, foto, dokumen, pesan kutipan/reply, dan *voice note*) dari Owner maupun Pembeli melalui kanal WhatsApp dan Telegram dengan mekanisme **Dual Persona** (Admin Toko untuk pelanggan eksternal berbasis Knowledge Base publik, dan Asisten Bisnis untuk internal Owner).

Selain interaksi percakapan, ruang lingkup produk mencakup pengelolaan hak akses kontak (*open/whitelist/blacklist*) dan moderasi grup anti-SARA (*Strict* dan *Smart AI*), penjadwalan tunggal maupun majemuk (*batch*) terintegrasi dua arah dengan Google Calendar beserta booking 2-langkah oleh Pembeli, pembukuan keuangan berstandar **SAK EMKM** (*double-entry*) yang tersinkronisasi ke Google Sheets melalui 7 alat MCP (*Model Context Protocol*), ekstraksi bukti transaksi/nota menggunakan OCR/Vision AI, ekspor laporan keuangan (PDF 4 skala usaha dan Excel 15 tab), serta pembuatan dan revisi Dokumen Umum/Kwitansi AI-First (PDF/DOCX) berversi. Sistem dilengkapi autentikasi Google OAuth 2.0 tanpa kata sandi, isolasi data berbasis PostgreSQL *Row-Level Security (RLS)* 3-role, sistem langganan Free/Pro berbasis Kredit USD dengan pembayaran Midtrans dan kurs FX otomatis, pemenuhan hak ekspor dan penghapusan akun UU PDP, serta Panel Admin Sistem 7 kanal yang beroperasi secara *metadata-only*.

### 1.4 Definisi dan Istilah

Pada bagian ini dijelaskan istilah serta akronim utama yang dipakai dalam penyusunan spesifikasi kebutuhan, diagram UML, dan arsitektur sistem Meseid:

- **Dual Persona**: Pemisahan penuh identitas, gaya bahasa, instruksi, preset model AI, dan akses data antara persona **Asisten Bisnis** (melayani Owner secara internal termasuk KB internal, jadwal, dan pembukuan) dan **Admin Toko** (melayani Pembeli secara eksternal hanya berbasis KB publik dan jam operasional).
- **RLS (Row-Level Security)**: Mekanisme keamanan tingkat baris pada PostgreSQL 16 yang menegakkan isolasi data antar-tenant berbasis `owner_id` melalui tiga konteks peran terpisah (`meseid_owner_ctx`, `meseid_admin_ctx`, `meseid_system_ctx`).
- **SAK EMKM**: Standar Akuntansi Keuangan Entitas Mikro, Kecil, dan Menengah berbasis pencatatan berpasangan (*double-entry*) yang memastikan total debit selalu sama dengan total kredit.
- **MCP (Model Context Protocol)**: Protokol pemanggilan alat terstruktur internal yang digunakan Asisten AI untuk mengeksekusi operasi pembukuan (7 tool keuangan) dan pembuatan dokumen/kwitansi secara terkendali.
- **OCR (Optical Character Recognition) / VLM**: Kemampuan AI Vision untuk mengekstrak teks, tanggal, item, dan nominal dari foto struk, nota, faktur, atau bukti transaksi yang dikirim Owner melalui WhatsApp/Telegram.
- **Knowledge Base (Publik & Internal)**: Kumpulan informasi bisnis (produk, harga, FAQ, kebijakan, lampiran foto) yang dikelola Owner melalui dashboard; entri publik diakses Admin Toko untuk Pembeli, sedangkan entri internal (SOP, HPP, catatan rahasia) hanya dapat diakses Asisten Bisnis oleh Owner.
- **ChatPacer**: Mekanisme *debouncing* dan pengelompokan pesan beruntun (jendela 15–20 detik, terpisah antara DM dan Grup) pada gateway bot untuk mencegah spam balasan dan risiko pemblokiran nomor WhatsApp.
- **Fallback**: Mekanisme respons cadangan deterministik yang dijalankan sistem tanpa memanggil AI Provider ketika AI Provider gagal merespons, kuota harian Free habis, atau saldo Pro Saldo habis.
- **Jurnal Umum & Jurnal Pembalik**: Catatan akuntansi kronologis (debit/kredit) atas transaksi bisnis, beserta mekanisme pembalikan (*reversal*) yang menjaga integritas jejak audit saat transaksi diubah atau dibatalkan.
- **Buku Pembantu**: Kumpulan catatan rinci pendukung Buku Besar yang mencakup Buku Kas, Buku Utang Usaha, Buku Piutang Usaha, dan Buku Aset Tetap.
- **Kredit USD & Kuota Harian**: Skema alokasi pemakaian AI berbasis biaya dolar AS (`credit_wallets` dan `credit_topup_lots`), dengan batas kuota harian pada paket Free (default `$0.0100/hari`), saldo fleksibel pada paket `Pro Saldo`, serta akses tanpa batas saldo pada `Pro Unlimited`.
- **Preset Model AI (Pure DB)**: Konfigurasi paket model AI (tier Free dan Pro, termasuk dukungan audio, vision, dan *web search*) yang dikelola Admin Sistem langsung di database dan langsung berlaku tanpa restart server.
- **Multi-tenant**: Arsitektur sistem yang melayani banyak Owner (bisnis) secara bersamaan dalam satu platform dengan isolasi penuh pada sesi bot (`owner_<owner_id>`), memori percakapan 6-lapis, dan data database.
- **Webhook**: Mekanisme HTTP callback real-time bertanda tangan kriptografi (seperti SHA-512 pada Midtrans) untuk memberi tahu sistem tentang status pembayaran atau event eksternal.
- **OAuth 2.0 (Incremental Scopes)**: Protokol otorisasi Google untuk login dashboard (SSO) dan akses bertahap ke Google Calendar, Google Drive, serta Google Sheets tanpa pernah menyimpan kata sandi pengguna dan tanpa mencabut izin sebelumnya (*Never Downgrade Scopes*).
- **UU PDP**: Undang-Undang Republik Indonesia Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi, diwujudkan melalui hak ekspor arsip data pribadi (`.zip`) dan hak penghapusan akun permanen (*Right to Erasure*).

### 1.5 Referensi

Berikut adalah referensi terkait standar penulisan, regulasi, standar akuntansi, keamanan, serta dokumentasi teknologi utama yang digunakan pada proyek Meseid:

- IEEE Computer Society. (1998). *IEEE Recommended Practice for Software Requirements Specifications (IEEE Std 830-1998)*. Institute of Electrical and Electronics Engineers.
- ISO/IEC/IEEE. (2018). *Systems and software engineering — Life cycle processes — Requirements engineering (ISO/IEC/IEEE 29148:2018)*.
- Wiegers, K., & Beatty, J. (2013). *Software Requirements* (Edisi ke-3). Microsoft Press.
- Republik Indonesia. (2022). *Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP)*.
- Ikatan Akuntan Indonesia (IAI). (2016). *Standar Akuntansi Keuangan Entitas Mikro, Kecil, dan Menengah (SAK EMKM)*.
- OWASP Foundation. (2021). *OWASP Top 10:2021 — The Ten Most Critical Web Application Security Risks*. https://owasp.org/Top10/
- PostgreSQL Global Development Group. *PostgreSQL 16 Documentation (Row Security Policies & Transactions)*. https://www.postgresql.org/docs/
- Redis Ltd. *Redis Documentation*. https://redis.io/docs/
- Oven. *Bun — Fast all-in-one JavaScript runtime*. https://bun.sh/
- Elysia.js. *Elysia — Ergonomic Web Framework for Bun*. https://elysiajs.com/
- Hono. *Hono — Ultrafast Web Framework for the Edges & Node.js*. https://hono.dev/
- WhiskeySockets. *Baileys v7 — WhatsApp Web Multi-Device API*. https://github.com/WhiskeySockets/Baileys
- grammY. *The Telegram Bot Framework for TypeScript/Node.js*. https://grammy.dev/
- Svelte. *SvelteKit 5 & Svelte Documentation*. https://svelte.dev/
- Tailwind Labs. *Tailwind CSS Documentation*. https://tailwindcss.com/
- Google Developers. *Google OAuth 2.0, Calendar API, Drive API, and Sheets API Documentation*. https://developers.google.com/
- Midtrans. *Midtrans Snap & HTTP Notification Webhook API Documentation*. https://docs.midtrans.com/
- Dokumen Internal Proyek: [00-constitution.md](../specs/00-constitution.md), [01-system-architecture.md](../specs/01-system-architecture.md), [02-non-functional-requirements.md](../specs/02-non-functional-requirements.md), [database.md](../database.md), [erd.md](../erd.md), [traceability-matrix.md](../specs/traceability-matrix.md).

---

## 2. Deskripsi Keseluruhan

### 2.1 Fungsi Produk

Sistem AI Helper Bisnis Meseid berfungsi untuk mengotomatisasi interaksi pelanggan, pendampingan operasional pemilik bisnis, penjadwalan kalender, pembukuan akuntansi SAK EMKM, serta pembuatan dokumen bisnis dan laporan otomatis melalui kanal percakapan WhatsApp dan Telegram yang didukung dashboard web. Fungsi utama perangkat lunak terbagi secara tegas ke dalam **delapan modul terintegrasi tanpa tumpang tindih tanggung jawab**:

- **Modul 1 — Manajemen Autentikasi, Onboarding & Privasi Akun (UU PDP)**: Menyediakan autentikasi berbasis Google OAuth 2.0 (SSO) dengan pemisahan peran (RBAC Owner vs Admin Sistem), pengisian onboarding dan profil bisnis (termasuk nomor WhatsApp pribadi dan sinkronisasi zona waktu IANA), serta pemenuhan hak privasi UU PDP berupa ekspor data pribadi (`.zip`) dan penghapusan akun permanen.
- **Modul 2 — Manajemen Kanal Bot, Hak Akses & Konfigurasi AI**: Menyediakan penautan dan pemutusan bot WhatsApp (QR multi-tenant dengan proteksi konflik nomor) dan bot Telegram (token terenkripsi + verifikasi OTP Owner), pengaturan hak akses kontak (*open/whitelist/blacklist*) dan analisis perilaku kontak, sinkronisasi grup WA beserta moderasi konten anti-SARA (*Strict* & *Smart AI*), pengelolaan Knowledge Base (Publik/Internal, media foto, impor CSV, serta pertanyaan tak terjawab), jam operasional, serta personalisasi Dual Persona, preset model Free/Pro, dan simulasi chat.
- **Modul 3 — Sistem Percakapan AI (Dual Persona & Moderasi Grup)**: Menangani lalu lintas pesan dua arah melalui WhatsApp dan Telegram dengan *ChatPacer* anti-ban (15–20 detik), dukungan input multimodal (teks, foto VLM, transkripsi *voice note*, pesan kutipan/reply), isolasi memori percakapan 6-lapis, pembersihan artefak reasoning (*AiCotCleaner*) dan *DiscussionOrchestrator* (Generator + Guardrail hingga 2 putaran), layanan Admin Toko untuk Pembeli, moderasi konten grup anti-SARA, konsultasi Asisten Bisnis (KB Internal & Web Search) untuk Owner, serta mekanisme fallback deterministik saat AI gagal atau kuota habis.
- **Modul 4 — Manajemen Penjadwalan, Google Calendar & Booking Pelanggan**: Menangani integrasi OAuth 2.0 Google Calendar dan sinkronisasi jadwal dua arah untuk membaca, membuat (tunggal maupun majemuk/batch dalam 12 bahasa dan dialek daerah melalui web/chat), mengedit, dan menghapus jadwal dengan pemeriksaan bentrok (*FreeBusy*) dan konfirmasi *fast-path*, kebijakan kalender grup (Opsi B: hanya grup berperan `assistant`), penerimaan permintaan booking 2-langkah dari Pembeli (dengan saklar ON/OFF dan usulan waktu alternatif), serta pengiriman pengingat otomatis ber-anti-race-guard.
- **Modul 5 — Pembukuan Akuntansi & Laporan Keuangan (SAK EMKM) [Pro]**: Fokus khusus pada domain akuntansi dan laporan keuangan: menghubungkan Google Drive & Sheets secara inkremental, inisialisasi serta *self-healing resync* Workspace Google Sheets (Blueprint 01–05), pencatatan transaksi berpasangan (*double-entry*) dari dashboard maupun chat/foto nota OCR via 7 AI MCP Tools, jurnal pembalik untuk ubah/batal transaksi, penyusunan dan analisis laporan keuangan (Laba Rugi, Neraca, Arus Kas, DER, Ringkasan Pajak), serta ekspor laporan keuangan ke PDF (4 skala usaha) dan Excel (15 tab).
- **Modul 6 — Pembuatan Dokumen Bisnis, Kwitansi & Arsip Berversi (AI-First) [Pro]**: Fokus khusus pada domain pembuatan dokumen administratif bisnis dan manajemen revisi: membuat kwitansi pembayaran, invoice/faktur, surat penawaran, dan nota dari template melalui chat Asisten (`doc_create_from_template`) maupun Dashboard Web dengan pengiriman lampiran langsung ke chat Owner, menyunting field isi dokumen, mengembalikan versi dokumen sebelumnya (`revert`) berproteksi Redis lock dengan snapshot otomatis (`v1`, `v2`, ...), serta pusat pencarian dan pengunduhan riwayat arsip dokumen berversi (termasuk berkas hasil ekspor laporan keuangan dari Modul 5).
- **Modul 7 — Manajemen Langganan, Kredit USD & Ringkasan Beranda**: Menyajikan ringkasan KPI riil di Beranda Owner, manajemen paket langganan (`Free`, `Pro Saldo`, `Pro Unlimited`), pembelian paket dan top-up Kredit USD via Midtrans Snap + verifikasi webhook SHA-512, perhitungan harga IDR otomatis berbasis kurs FX publik, kuota harian Free, serta *graceful fallback* saat masa aktif atau saldo berakhir.
- **Modul 8 — Manajemen Platform Admin (7 Kanal Metadata-Only)**: Menyediakan dashboard khusus Admin Sistem (`/dashboard-admin`) untuk melihat ringkasan KPI platform, daftar Owner, telemetri pemakaian token & biaya USD/IDR, pengelolaan provider & preset model AI (*Pure DB*) beserta leksikon moderasi anti-SARA, pengelolaan tarif paket/top-up/kuota gratis/kurs FX, pemantauan kesehatan kanal, log error, dan alert, serta penangguhan/pemulihan akun Owner dengan *append-only audit log*.

### 2.2 Penggolongan Karakteristik Pengguna dan Aktor Sistem

Dalam pemodelan UML Meseid Versi 2.0, seluruh aktor yang tampil pada Use Case Diagram merupakan aktor konkret yang terhubung langsung ke use case terkait. Hubungan **Generalisasi / Inheritance Aktor** (`Child --|> Parent`) hanya diterapkan pada spesialisasi yang memenuhi prinsip *is-a* secara ketat, yaitu `Owner Pro` yang mewarisi seluruh kapabilitas `Owner Bisnis (Paket Free)` pada Modul 2 dan Modul 7.

#### 2.2.1 Aktor Manusia

1. **`Owner Bisnis (Paket Free)` *(ACT-01)***: Pemilik atau pengelola UMKM pada paket standar. Melakukan autentikasi web (Login Google OAuth 2.0 & Logout), menyelesaikan onboarding, mengelola profil/nomor WA, menautkan bot WA & Telegram, mengatur hak akses & moderasi grup, mengelola KB publik/internal, jam operasional, Dual Persona dengan preset model Free, penjadwalan Google Calendar, booking pelanggan, berlangganan/melihat Beranda, serta menggunakan hak privasi UU PDP. Pada paket ini berlaku batas kuota harian (`$0.0100/hari`) dan penguncian fitur Pro-Only.
2. **`Owner Pro` *(mewarisi `Owner Bisnis` — ACT-02)***: Pemilik bisnis berlangganan aktif `Pro Saldo` atau `Pro Unlimited`. Mewarisi seluruh hak akses `Owner Bisnis (Paket Free)` ditambah akses eksklusif fitur Pro-Only: preset model AI Pro & multimodal, koneksi Google Drive/Sheets inkremental, pembukuan akuntansi SAK EMKM + Google Sheets MCP + OCR nota, ekspor laporan keuangan PDF/Excel, Dokumen Umum/Kwitansi AI-First berversi, serta top-up Kredit USD tambahan.
3. **`Admin Sistem` *(ACT-03)***: Staf pengelola platform yang melakukan login Google OAuth 2.0 dan diarahkan secara otomatis ke `/dashboard-admin` dengan konteks PostgreSQL `meseid_admin_ctx` (*metadata-only*).
4. **`Pembeli (Pelanggan Umum)` *(ACT-04)***: Pelanggan atau calon pelanggan Owner yang bertanya seputar produk/bisnis kepada Admin Toko (berbasis KB publik & jam operasional) serta mengajukan booking jadwal temu 2-langkah.
5. **`Anggota Grup` *(ACT-05)***: Peserta grup WhatsApp/Telegram aktif yang berinteraksi dengan bot sesuai peran grup (`admin` atau `assistant`), tunduk pada kebijakan kalender Opsi B serta sistem moderasi konten anti-SARA.

#### 2.2.2 Aktor Sistem (Aktor Pendukung / Sekunder)

Aktor sistem berada pada sisi kanan diagram Use Case sebagai layanan eksternal atau pemicu terjadwal yang berinteraksi dengan sistem utama:

- **AI Provider Gateway**: Lapisan abstraksi Multi-Provider AI (Vercel AI Gateway, OpenRouter, dan provider OpenAI-compatible lainnya yang dikonfigurasi secara *Pure DB*) untuk pemrosesan bahasa alami, transkripsi audio, analisis gambar (OCR/VLM), pencarian web, verifikasi moderasi Smart AI, serta Guardrail sekunder.
- **Google API (OAuth 2.0, Calendar, Drive, Sheets)**: Layanan Google yang menyediakan autentikasi SSO, sinkronisasi jadwal dua arah, penyimpanan dokumen berversi, serta sinkronisasi spreadsheet akuntansi SAK EMKM (Blueprint 01–05).
- **WhatsApp (Baileys WebSocket)**: Kanal pesan multi-perangkat untuk sesi multi-tenant (`owner_<owner_id>`) yang menangani pesan masuk/keluar, media, kutipan, dan penemuan grup otomatis.
- **Telegram (Telegram Bot API / Grammy)**: Kanal pesan resmi berbasis bot token terenkripsi dan verifikasi OTP Owner.
- **Midtrans (Payment Gateway)**: Layanan pembayaran Snap Checkout dan verifikasi webhook bertanda tangan SHA-512 untuk aktivasi paket Pro dan top-up Kredit USD.
- **FX Oracle**: Penyedia kurs valuta asing USD/IDR berjenjang (`open.er-api`, `frankfurter`, `fawazahmed0`) untuk penentuan tarif IDR dinamis.
- **System Scheduler**: Worker latar belakang sistem yang memicu pengiriman pengingat jadwal (`reminders`) secara periodik, rekonsiliasi kurs FX, dan sinkronisasi latar belakang.

### 2.3 Lingkungan Operasi

Sistem AI Helper Bisnis Meseid beroperasi sebagai layanan cloud multi-tenant tercontainerisasi menggunakan **Docker Compose** tanpa ketergantungan perangkat keras khusus di sisi pengguna:

- **Sisi Server / Backend & Bot Gateway (Cloud)**
  - **API Core (`apps/api`)**: Berjalan di atas runtime **Bun** dengan framework **ElysiaJS**, mengelola 150 endpoint REST (`/api/auth`, `/api/owner`, `/api/admin`, `/api/bot`, `/api/chat`, `/api/billing`, `/api/internal`), pipeline chat Dual Persona, Finance MCP, Schedule Reminder Worker, dan FX Scheduler.
  - **Bot Gateway (`apps/bot`)**: Berjalan di atas **Node.js 22** dengan framework **Hono**, pustaka **Baileys v7** (WhatsApp Web Multi-Device dengan dukungan `@lid`), dan **Grammy** (Telegram Bot API), menangani manajemen lifecycle sesi multi-tenant, *ChatPacer* anti-ban, auto-discovery grup, dan auto-restore sesi saat startup.
  - **Basis Data & Cache**: **PostgreSQL 16** (51 tabel, 9 view, 41 routine/trigger) dengan isolasi **Row-Level Security (RLS) 3-role**, serta **Redis** untuk penyimpanan status autentikasi Baileys (`wa:session:owner_*`), *distributed lock* sinkronisasi Google Sheets, dan cache kurs FX.
- **Sisi Dashboard Web (Client)**
  - **Web Frontend (`apps/web`)**: Dibangun dengan **SvelteKit 5**, TypeScript, Vite, dan **Tailwind CSS** (menggunakan 100% ikon SVG inline tanpa emoji mentah), menyediakan Dashboard Owner (10 tab + Onboarding `/overview`) dan Dashboard Admin (7 kanal di `/dashboard-admin`). Dapat diakses melalui peramban modern (Chrome, Firefox, Edge, Safari versi terbaru) secara responsif pada desktop, tablet, maupun ponsel.

### 2.4 Batasan Desain dan Implementasi

Pengembangan dan operasional sistem Meseid tunduk pada batasan teknis, keamanan, dan keandalan berikut:

- **Batasan Performa & Anti-Ban (`ChatPacer`)**: Untuk melindungi nomor WhatsApp dari pemblokiran akibat balasan beruntun, pesan masuk yang dikirim berturut-turut dikelompokkan oleh `ChatPacer` selama jendela debounce **15–20 detik** (terpisah antara DM dan Grup). Setelah jendela debounce selesai, sistem mulai memproses pesan paling lambat 3 detik di luar waktu tunggu AI Provider, dengan seluruh pemanggilan LLM dieksekusi di luar transaksi database PostgreSQL (*zero idle-in-transaction*).
- **Mode Produksi Database Murni (*Pure DB*) & Larangan Sesi `default`**: Seluruh identitas tenant, sesi kanal, provider AI, dan preset model wajib dibaca dari PostgreSQL. Sistem menerapkan prinsip *fail-closed* dan dilarang menginisialisasi sesi fallback `"default"` tanpa `owner_id` yang valid maupun mengandalkan API key hardcoded dari `.env`.
- **Batasan Keamanan & Isolasi Multi-Tenant**: Seluruh komunikasi wajib terenkripsi HTTPS/TLS 1.2+. Autentikasi web menggunakan Google OAuth 2.0 tanpa penyimpanan kata sandi, dilindungi cookie `HttpOnly` bertanda tangan JWT dan state anti-CSRF. Isolasi data antar-tenant ditegakkan langsung oleh PostgreSQL RLS 3-role, kredensial pihak ketiga dienkripsi sebelum disimpan, rute internal dilindungi `x-internal-secret` (*constant-time*), dan webhook Midtrans wajib lolos verifikasi tanda tangan SHA-512.
- **Batasan Integrasi & Pemeliharaan**: Dashboard web tidak pernah berkomunikasi langsung ke WhatsApp/Telegram maupun AI Provider melainkan selalu melalui backend API. Seluruh kode sumber mengikuti prinsip arsitektur SRP (*1 file = 1 operasi*) dengan batas maksimal 400 baris per berkas, serta dokumentasi skema/spesifikasi dijaga sinkron secara otomatis oleh test CI.
- **Batasan Ketergantungan Pihak Ketiga**: Integrasi WhatsApp menggunakan pustaka tidak resmi (Baileys v7), sehingga koneksi dapat terputus akibat perubahan protokol atau logout dari perangkat ponsel. Sistem menyediakan *single-flight reconnect* dengan *exponential backoff*, *session watchdog*, serta deteksi logout permanen (kode 401/403) agar status tersinkronisasi bersih ke database dan antarmuka tanpa kehilangan histori percakapan.

---

## 3. Spesifikasi Kebutuhan Fungsional, Use Case Diagram, dan Use Case Description

### 3.1 Functional Requirements (8 Modul — 76 Kebutuhan Terukur)

Kebutuhan fungsional sistem Meseid dikelompokkan secara konsisten ke dalam **8 modul utama** yang berkorespondensi langsung dengan 8 Use Case Diagram dan 14 kelompok ID kebutuhan (`FR-01` s/d `FR-14`) pada matriks keterlacakan sistem.

#### Modul 1 — Manajemen Autentikasi, Onboarding & Privasi Akun (UU PDP)

| Kelompok FR | Spesifikasi Kebutuhan Fungsional |
| --- | --- |
| **FR-01 (Autentikasi Google OAuth & RBAC)** | - `FR-01.1`: Sistem harus memblokir akses Guest ke halaman terproteksi (`/dashboard`, `/overview`, `/keuangan`, `/dokumen`, `/dashboard-admin`) tanpa sesi valid dan mengarahkannya ke halaman login (`/join-us` atau `/`).<br>- `FR-01.2`: Sistem harus memproses autentikasi Google OAuth 2.0 dengan validasi parameter `state` anti-CSRF, menerbitkan cookie sesi `HttpOnly` bertanda tangan JWT, serta membuat atau memuat entitas `users` dan `owners` secara otomatis pada login pertama.<br>- `FR-01.3`: Sistem harus menolak akses pengguna berperan `owner` ke rute `/dashboard-admin` atau endpoint `/api/admin/*` dengan respons `HTTP 403` / pengalihan tanpa memuat data admin.<br>- `FR-01.4`: Sistem harus mengarahkan pengguna berperan `admin` yang login via Google OAuth ke `/dashboard-admin` dengan konteks PostgreSQL `meseid_admin_ctx` (*metadata-only*).<br>- `FR-01.5`: Sistem harus menghapus cookie sesi secara penuh saat pengguna melakukan logout sehingga akses ulang ke halaman privat wajib melalui login kembali. |
| **FR-02 (Onboarding, Profil & Ringkasan Beranda)** | - `FR-02.1`: Sistem harus menyediakan form onboarding awal bagi Owner baru (`businessName`, `businessType`, `businessDescription`, `ownerPhone`, `personalization`, dan `knowledgeBase`), menyimpannya secara atomik, menandai `onboarding_completed = true`, dan mendaftarkan nomor WA pribadi Owner sebagai kontak terlindungi.<br>- `FR-02.2`: Sistem harus memvalidasi seluruh payload onboarding dan profil, serta menolak isian wajib kosong, format nomor telepon tidak sah, atau zona waktu di luar standar IANA dengan `HTTP 400` dan pesan validasi yang jelas.<br>- `FR-02.3`: Sistem harus menampilkan banner panduan (`BotUnconfiguredBanner`) pada Dashboard Owner selama belum ada kanal WhatsApp maupun Telegram yang berstatus `connected`, dengan tautan langsung ke tab **Kanal**.<br>- `FR-02.4`: Sistem harus mendeteksi perbedaan zona waktu IANA peramban Owner terhadap profil default `Asia/Jakarta` dan menawarkan sinkronisasi zona waktu satu-klik.<br>- `FR-02.5`: Sistem harus menyajikan data agregasi riil tenant pada tab **Beranda** (tanpa data dummy/placeholder) serta melakukan *pre-fill* konfigurasi saat Owner membuka kembali `/overview`. |
| **FR-13 (Pengaturan Profil, Ganti Nomor WA & Hak UU PDP)** | - `FR-13.1`: Sistem harus menormalisasi format nomor telepon (`08`/`+62`/`62`) saat Owner memperbarui profil atau mengganti nomor WhatsApp pribadinya, segera memindahkan hak pengenalan Owner/Asisten dan proteksi whitelist ke nomor baru, serta mencabut hak Owner dari nomor lama.<br>- `FR-13.2`: Sistem harus menyediakan fitur ekspor data pribadi bagi Owner sesuai UU PDP dengan mengemas seluruh data profil, Knowledge Base, jadwal, dan log milik tenant tersebut ke dalam arsip `.zip` siap unduh.<br>- `FR-13.3`: Sistem harus menyediakan fitur penghapusan akun permanen dengan konfirmasi eksplisit, yang memutus seluruh sesi bot WhatsApp/Telegram, menjalankan prosedur `delete_owner_data`, dan menghapus sesi autentikasi secara permanen. |

#### Modul 2 — Manajemen Kanal Bot, Hak Akses & Konfigurasi AI

| Kelompok FR | Spesifikasi Kebutuhan Fungsional |
| --- | --- |
| **FR-03 (Tautan Bot WhatsApp & Proteksi Konflik)** | - `FR-03.1`: Sistem dilarang menginisialisasi sesi fallback `"default"` dan harus mengabaikan pesan masuk pada nomor WhatsApp yang belum ditautkan melalui pemindaian QR oleh Owner terautentikasi.<br>- `FR-03.2`: Sistem harus menghasilkan QR WhatsApp terikat tenant (`owner_<id>`), menyimpan kredensial Baileys pada kunci Redis `wa:session:owner_<id>`, memperbarui `channel_connections.status = 'connected'`, dan menampilkan status terhubung secara real-time di tab **Kanal**.<br>- `FR-03.3`: Sistem harus menahan loop reconnect agresif saat QR kedaluwarsa atau mengalami timeout 408 sebelum paired, serta menyediakan aksi reset/muat ulang QR bagi Owner.<br>- `FR-03.4`: Sistem harus mendeteksi dan menolak upaya klaim nomor WhatsApp yang sudah terhubung ke Owner lain (konflik lintas tenant), memutus pairing tidak sah, mengirim peringatan keamanan, dan menjaga sesi pemilik asli tetap aman.<br>- `FR-03.5`: Sistem harus mengenali penyambungan ulang nomor WhatsApp oleh Owner yang sama (*seamless reconnect*), menggantikan soket lama secara bersih, dan menyambung kembali tanpa error konflik.<br>- `FR-03.6`: Sistem harus mendeteksi logout permanen dari perangkat ponsel (kode 401/403), menghentikan timer reconnect, menghapus kredensial sesi, dan menyinkronkan status `disconnected` ke database dan UI.<br>- `FR-03.7`: Sistem harus mengizinkan Owner memutus koneksi WhatsApp dari dashboard, menghentikan sesi pada gateway bot, membersihkan kredensial Redis/disk, dan mengubah status menjadi `disconnected`. |
| **FR-04 (Tautan Bot Telegram & OTP Owner)** | - `FR-04.1`: Sistem harus memvalidasi token Bot Telegram yang dimasukkan Owner ke Telegram Bot API serta menolak token tidak valid atau token yang sudah dipakai oleh tenant lain.<br>- `FR-04.2`: Sistem harus mengenkripsi token Bot Telegram yang valid pada `channel_connections`, mendaftarkan instance bot pada gateway bot, dan menampilkan status **Terhubung**.<br>- `FR-04.3`: Sistem harus menghasilkan kode OTP sekali pakai berbatas waktu bagi Owner, lalu memverifikasi perintah `/otp <kode>` yang dikirim di chat pribadi ke bot untuk mengikat `telegram_owner_chat_id` dan melindungi akun Telegram Owner.<br>- `FR-04.4`: Sistem harus menolak perintah `/otp` dengan kode salah/kedaluwarsa atau yang dikirim di dalam grup Telegram, tanpa memberikan hak akses Owner/Asisten. |
| **FR-05 (Hak Akses Kontak, Grup WA & Moderasi Anti-SARA)** | - `FR-05.1`: Sistem harus menolak setiap permintaan penghapusan atau pemblokiran (*blacklist*) terhadap nomor/ID milik Owner sendiri (WhatsApp maupun Telegram) agar status Owner selalu aktif dan terlindungi.<br>- `FR-05.2`: Saat mode akses pelanggan disetel ke `whitelist`, sistem hanya boleh membalas kontak pribadi yang terdaftar berstatus `active` (selain Owner) dan mengabaikan kontak tidak terdaftar.<br>- `FR-05.3`: Sistem harus mengabaikan pesan dari kontak berstatus `blocked` (*blacklist*) meskipun mode akses pelanggan sedang `open`.<br>- `FR-05.4`: Sistem harus menyinkronkan seluruh grup WhatsApp (`@g.us`) secara *idempotent* dengan status awal `disabled` saat bot terhubung, diundang/diundang ulang ke grup (termasuk dukungan LID Baileys v7), atau saat Owner menekan tombol sinkronisasi grup.<br>- `FR-05.5`: Sistem harus mengabaikan seluruh pesan dan mention pada grup berstatus `disabled` hingga Owner mengaktifkannya dan menetapkan peran grup (`admin` atau `assistant`).<br>- `FR-05.6`: Saat moderasi grup aktif dalam mode `strict`, sistem harus memeriksa pesan teks dan *Voice Note* (pada model `supports_audio = true`) terhadap leksikon anti-SARA (termasuk normalisasi *leetspeak*/unicode), mencatat pelanggaran pada `moderation_violation_logs`, menambah hitungan strike pada `moderation_sender_strikes`, dan mengirim peringatan dengan mention `@user`.<br>- `FR-05.7`: Saat moderasi grup aktif dalam mode `smart_ai` dengan instruksi kustom, sistem harus menjalankan verifikasi konteks tahap kedua (`AiContextVerifier`) sehingga kata ambigu yang sesuai konteks bisnis lolos tanpa strike, sementara ujaran makian/SARA tetap ditindak.<br>- `FR-05.8`: Sistem harus mendukung analisis profil perilaku kontak dari riwayat percakapan dengan mengunci akun Free/kehabisan kredit ke model gratis (`nvidia/nemotron-3.5-lightning-free`) dan menyimpan ringkasannya pada aturan akses terkait. |
| **FR-06 (Knowledge Base, Live Spreadsheet, Media Foto & Pertanyaan Tak Terjawab)** | - `FR-06.1`: Sistem harus mengizinkan Owner membuat, mengubah, menghapus, dan mengimpor massal (CSV/batch) entri Knowledge Base (`category`, `title`, `content`, `is_internal`) di bawah isolasi RLS tenant.<br>- `FR-06.2`: Saat melayani Pembeli (persona `admin`), sistem hanya boleh menyuntikkan entri KB Publik (`is_internal = false`), menolak *prompt injection* untuk membocorkan KB Internal, dan menahan klaim harga/diskon fiktif melalui Guardrail.<br>- `FR-06.3`: Saat melayani Owner (persona `assistant`), sistem harus menyuntikkan seluruh entri KB Publik dan KB Internal (`is_internal = true`) sehingga Owner dapat mengakses SOP internal, HPP, dan catatan rahasia.<br>- `FR-06.4`: Sistem harus mengizinkan Owner mengunggah lampiran foto pada entri KB serta menginstruksikan AI memilih `kb_media_ids` yang relevan (terdeduplikasi bersih) untuk dikirim beserta caption melalui gateway bot.<br>- `FR-06.5`: Sistem harus mencatat pertanyaan Pembeli yang tidak terjawab oleh KB atau gagal lolos audit keamanan putaran kedua ke tabel `unanswered_questions` (beserta `channel` dan `rejection_reason`), sehingga Owner dapat meninjau dan menandainya selesai setelah melengkapi KB.<br>- `FR-06.6`: Sistem harus menyediakan pratinjau Google Sheets (`inspect`) via Google Drive/Picker atau tautan publik dengan validasi anti-SSRF di luar transaksi DB, mengembalikan daftar tab, header baris terpilih, dan maks. 5 baris pratinjau.<br>- `FR-06.7`: Sistem harus mengizinkan Owner menyimpan sumber Live Spreadsheet KB dengan *Column Allowlist* (`selected_columns`), visibilitas Publik/Internal, `sync_ttl_seconds`, `ai_instructions`, snapshot hingga 1.000 baris di bawah RLS tenant, dan kuota paket.<br>- `FR-06.8`: Sistem harus mendukung pembuatan file Google Sheets baru di folder Drive Meseid milik Owner (opsional diisi dari CSV awal) menggunakan scope `drive.file`.<br>- `FR-06.9`: Sistem harus mendukung sinkronisasi manual sumber Live Spreadsheet di luar transaksi DB untuk memperbarui snapshot dan status sinkronisasi.<br>- `FR-06.10`: Sistem harus memuat sumber Live Spreadsheet aktif pada `ContextLoader` & Simulasi Persona sesuai visibilitas persona, melakukan *lazy-refresh* di luar transaksi DB dengan *singleflight lock* saat TTL habis, serta menyuntikkan data ringkas beserta cap waktu pembaruan dan aturan baca AI.<br>- `FR-06.11`: Sistem harus menerapkan pra-penyaringan kata kunci (maks. 40 baris relevan) bila sumber Live Spreadsheet memiliki lebih dari 50 baris aktif agar hemat token pada model *free-tier*.<br>- `FR-06.12`: Sistem harus mencatat `sync_status = 'error'` dengan pesan ramah dan tetap mempertahankan snapshot valid terakhir (*graceful stale fallback*) apabila sinkronisasi Google Sheets gagal. |
| **FR-07 (Dual Persona AI, Preset Model & Simulasi Chat)** | - `FR-07.1`: Sistem harus mengizinkan Owner menyimpan konfigurasi Dual Persona (nama bot, gaya bicara, aturan khusus, bahasa balasan, dan `preset_code`/model) secara terpisah untuk Asisten Pemilik dan Admin Toko.<br>- `FR-07.2`: Sistem harus menolak pemilihan preset model bertier `pro` oleh Owner berstatus Free baik di UI maupun API (`HTTP 403 Forbidden`) serta menandainya `is_accessible = false`.<br>- `FR-07.3`: Sistem harus menerapkan direktif *Auto-Mirroring* saat `responseLanguage` kosong atau `'auto'` agar bot membalas dalam bahasa yang sama dengan penanya, serta mengunci bahasa balasan pada Mode Strict saat bahasa khusus ditetapkan Owner.<br>- `FR-07.4`: Sistem harus menyediakan simulasi chat pada tab **Persona Bot** yang mengeksekusi prompt, KB, dan preset model sesuai persona terpilih (`assistant` vs `admin`) tanpa mengirim pesan keluar ke WhatsApp/Telegram.<br>- `FR-07.5`: Apabila preset aktif memiliki `supports_web_search = true` dan persona adalah `assistant`, sistem harus mengaktifkan pencarian web real-time dan meneruskan tool pencarian ke AI Gateway. |

#### Modul 3 — Sistem Percakapan AI (Dual Persona & Moderasi Grup)

| Kelompok FR | Spesifikasi Kebutuhan Fungsional |
| --- | --- |
| **FR-08 (ChatPacer, Multimodal, Jam Operasional, Guardrail & Isolasi Memori)** | - `FR-08.1`: Sistem harus mengelompokkan beberapa pesan pendek beruntun dari pengirim yang sama melalui `ChatPacer` (jendela 15–20 detik, terpisah antara DM dan Grup) lalu mengirimkan satu balasan utuh yang rapi.<br>- `FR-08.2`: Sistem harus mengekstrak konteks pesan yang dibalas/dikutip (*Reply / Quoted Message* berupa teks, *extendedText*, atau caption gambar) melalui `QuotedMessageExtractor` dan menyuntikkannya ke konteks AI.<br>- `FR-08.3`: Sistem harus memproses pesan multimodal berupa *Voice Note* (normalisasi MIME audio & transkripsi via `AudioTranscriber` berkredensial *Pure DB*) dan Foto (kompresi `ImageOptimizer` untuk VLM) pada preset model yang mendukung audio/vision.<br>- `FR-08.4`: Sistem harus mengevaluasi status buka/tutup toko berdasarkan jam operasional dan hari pengecualian/libur sesuai zona waktu Owner, serta menginformasikan jadwal buka berikutnya kepada Pembeli yang menghubungi di luar jam operasional.<br>- `FR-08.5`: Sistem harus meringkas riwayat percakapan saat melebihi jendela pendek menggunakan model preset aktif di luar transaksi DB, membersihkan seluruh artefak *Chain-of-Thought* (`<think>`, monolog internal, JSON mentah) via `AiCotCleaner` + Guardrail, serta memformat tipografi khusus WhatsApp dan HTML aman Telegram.<br>- `FR-08.6`: Sistem harus mengisolasi riwayat percakapan (`conversation_messages`), memori, dan konteks bot berdasarkan 6 lapis (`owner_id`, `channel`, `chat_id`, `sender_id`, `persona`, `thread`) agar percakapan antar-tenant dan antar-pengguna tidak pernah tercampur. |

#### Modul 4 — Manajemen Penjadwalan, Google Calendar & Booking Pelanggan

| Kelompok FR | Spesifikasi Kebutuhan Fungsional |
| --- | --- |
| **FR-09 (Penjadwalan Tunggal & Majemuk, Google Calendar, Booking & Reminder)** | - `FR-09.1`: Sistem harus menghubungkan Google Calendar Owner via OAuth 2.0 dan menyinkronkan jadwal yang dibuat di web ke Google Calendar sesuai zona waktu IANA Owner (termasuk dukungan event *All-Day* dan deteksi bentrok *FreeBusy*).<br>- `FR-09.2`: Sistem harus memproses permintaan pembuatan 1 jadwal melalui chat (mendukung 12 bahasa dan dialek daerah seperti Jawa/Sunda serta rentang durasi fleksibel), lalu mengeksekusi *fast-path* `fn_confirm_pending_action` setelah konfirmasi untuk menyimpan ke PostgreSQL dan Google Calendar tanpa *looping* konfirmasi.<br>- `FR-09.3`: Sistem harus memproses beberapa agenda sekaligus dalam satu pesan (*jadwal majemuk / batch*), menampilkan draf ringkasan untuk dikonfirmasi, lalu menyimpan dan menyinkronkan seluruh item ke Google Calendar secara serentak.<br>- `FR-09.4`: Sistem harus menyinkronkan perubahan jam/pengingat maupun penghapusan jadwal dari chat/web ke Google Calendar, serta merekonsiliasi event yang dihapus dari sisi Google saat sinkronisasi manual/otomatis.<br>- `FR-09.5`: Saat saklar Booking Pelanggan OFF, sistem harus menolak booking pelanggan dengan sopan dan mencegat klaim booking palsu (`guardFakeCustomerBookingReply`); saat ON, sistem harus memandu booking 2-langkah (ajukan → konfirmasi), memeriksa slot kosong berdasarkan Google Calendar & `business_hours`, menyimpan ke `bookings`, dan mengirim notifikasi ke Owner (dengan opsi setujui, tolak, atau usulkan waktu alternatif).<br>- `FR-09.6`: Sistem harus menerapkan Kebijakan Kalender Grup (Opsi B): memblokir akses kalender pada grup berperan `admin` dan hanya mengizinkan pengelolaan jadwal dengan isolasi draf pada grup berperan `assistant`.<br>- `FR-09.7`: Sistem harus menjalankan worker pengingat (`reminders`) dengan proteksi anti-race-guard untuk mengirim pengingat tepat satu kali ke target DM atau grup (`@g.us`) yang valid. |

#### Modul 5 — Pembukuan Akuntansi & Laporan Keuangan (SAK EMKM) [Pro]

| Kelompok FR | Spesifikasi Kebutuhan Fungsional |
| --- | --- |
| **FR-11 (Keuangan SAK EMKM, Google Workspace MCP & Ekspor Laporan)** | - `FR-11.1`: Bagi Owner Pro, sistem harus menghubungkan Google Workspace (Drive & Sheets) dengan izin inkremental tanpa mencabut izin Calendar (*Never Downgrade Scopes*), membuat struktur folder Meseid beserta Blueprint Spreadsheet 01–05, dan menyimpannya pada `finance_sheet_bindings`.<br>- `FR-11.2`: Sistem harus mencatat transaksi keuangan Owner Pro dari Dashboard maupun chat (teks, *Voice Note*, dan foto struk/nota OCR melalui 7 AI MCP Tools dengan disambiguasi dan konfirmasi 12 bahasa) ke `jurnal_umum`/`jurnal_baris` yang seimbang (serta `buku_pembantu`, `fixed_assets`, `transaction_evidences` bila relevan) dan memicu *debounce ripple sync* ke Google Sheets.<br>- `FR-11.3`: Sistem harus menolak pencatatan keuangan yang berasal dari Pembeli (mode `admin`), membuang payload `transaction`/`finance_mcp`, dan tidak menyentuh jurnal maupun Google Sheets Owner.<br>- `FR-11.4`: Saat Owner mengubah atau membatalkan transaksi, sistem harus membuat jurnal pembalik melalui `fn_reverse_journal`, menampilkan label bisnis yang ramah di UI, dan memperbarui baris Google Sheets tanpa merusak rumus (*anti-`#REF!`*).<br>- `FR-11.5`: Sistem harus mendeteksi file Google Sheets yang rusak atau berada di *Trash* dan menyediakan *self-healing resync* berproteksi Redis lock untuk menyinkronkan ulang seluruh data secara bersih dari PostgreSQL.<br>- `FR-11.6`: Sistem harus menyusun laporan keuangan (Laba Rugi, Neraca, Arus Kas, DER, Ringkasan Pajak) serta mengekspornya ke **PDF (4 skala usaha)** dan **Excel (15 tab)** yang konsisten dengan Buku Besar, menyimpannya ke Pusat Arsip berversi (`v1`, `v2`), serta mendukung permintaan bagian laporan selektif lewat chat. |

#### Modul 6 — Pembuatan Dokumen Bisnis, Kwitansi & Arsip Berversi (AI-First) [Pro]

| Kelompok FR | Spesifikasi Kebutuhan Fungsional |
| --- | --- |
| **FR-12 (Dokumen Bisnis, Kwitansi AI-First & Pusat Arsip Berversi)** | - `FR-12.1`: Sistem harus mengizinkan Owner Pro membuat kwitansi pembayaran, invoice/faktur, surat penawaran, atau nota bisnis melalui chat Asisten (tool `doc_create_from_template`) maupun Dashboard, merender berkas (PDF/DOCX), menyimpannya ke `documents` dan `document_versions` (`v1`), serta mengirimkan lampiran berkas kembali ke chat Owner.<br>- `FR-12.2`: Saat Owner menyunting field dokumen atau mengembalikan ke versi sebelumnya (`revert`) dengan proteksi Redis lock, sistem harus membuat snapshot versi baru (`v2`, `v3`, ...) sambil menjaga seluruh riwayat versi terdahulu tetap dapat diunduh.<br>- `FR-12.3`: Sistem harus menolak upaya Pembeli membuat, membaca, atau mengunduh arsip dokumen bisnis Owner baik melalui chat maupun API dengan isolasi penuh per `owner_id`. |

#### Modul 7 — Manajemen Langganan, Kredit USD & Ringkasan Beranda

| Kelompok FR | Spesifikasi Kebutuhan Fungsional |
| --- | --- |
| **FR-10 (Langganan Free/Pro, Kredit USD, FX Oracle & Midtrans)** | - `FR-10.1`: Saat Owner berstatus paket Free (atau langganan Pro telah `expired`), sistem harus menampilkan layar kunci `ProFeatureLockScreen` pada tab **Keuangan** & **Dokumen** dan menolak akses langsung ke API keuangan/dokumen dengan `HTTP 403 Forbidden`.<br>- `FR-10.2`: Sistem harus mengarahkan checkout paket Pro atau top-up kredit ke Midtrans Snap, memverifikasi webhook `settlement`/`capture` bertanda tangan SHA-512 (atau rekonsiliasi manual), mengaktifkan langganan/menambah lot kredit USD secara atomik melalui `fn_activate_subscription`, dan segera membuka fitur Pro-Only.<br>- `FR-10.3`: Saat transaksi Midtrans dibatalkan (`cancel`), ditolak (`deny`), atau kedaluwarsa (`expire`), sistem harus mencatat status gagal di `payment_history` dan mempertahankan akun tetap Free tanpa menambah saldo.<br>- `FR-10.4`: Saat Owner paket Free mencapai batas kuota kredit harian (`free_quota_policies`, default `$0.0100/hari`), sistem harus menghentikan pemanggilan AI lanjutan hari itu dengan balasan fallback ramah hingga rollover harian berikutnya (`fn_next_day_midnight`).<br>- `FR-10.5`: Saat masa aktif Pro berakhir atau saldo `Pro Saldo` habis (`$0`), sistem harus menjalankan *graceful fallback* ke kebijakan/model gratis (kecuali `Pro Unlimited`) dan mengunci kembali fitur Pro-Only.<br>- `FR-10.6`: Sistem harus menghitung harga IDR paket/top-up dari kurs efektif USD/IDR (Redis/DB/FX Oracle), menerapkan buffer spread FX, dan membulatkan ke atas ke kelipatan `roundingStepIdr`. |

#### Modul 8 — Manajemen Platform Admin (7 Kanal Metadata-Only)

| Kelompok FR | Spesifikasi Kebutuhan Fungsional |
| --- | --- |
| **FR-14 (Panel Admin Operasional Kanal 1–7 & Tata Kelola)** | - `FR-14.1`: Sistem harus menyajikan KPI platform (Kanal 1 **Ringkasan**), daftar tenant beserta pencarian/filter (Kanal 2 **Daftar Owner**), dan telemetri pemakaian token/biaya USD & IDR (Kanal 3 **Token & Biaya**) secara *metadata-only* tanpa pernah menampilkan isi chat, KB privat, atau rincian transaksi jurnal Owner.<br>- `FR-14.2`: Sistem harus mengizinkan Admin Sistem mengelola provider AI (`ai_providers`), preset model (`ai_model_presets`) termasuk test koneksi & *discover models*, serta leksikon moderasi anti-SARA pada Kanal 4 secara *Pure DB* yang langsung berlaku di runtime tanpa restart server.<br>- `FR-14.3`: Sistem harus mengizinkan Admin Sistem mengatur harga manual paket/top-up, kebijakan kuota gratis, mode `Pro Unlimited`, penyesuaian kredit, dan menekan **Reset Otomatis FX** pada Kanal 5 agar tarif IDR mengikuti kurs FX terbaru.<br>- `FR-14.4`: Sistem harus menyediakan pemantauan log error berfilter severity/waktu, pengelolaan alert operasional, pemantauan kesehatan kanal, pembersihan log lama (`purge`), serta reset status kanal macet (`reset-stale`) pada Kanal 6.<br>- `FR-14.5`: Sistem harus mengizinkan Admin Sistem menangguhkan akun Owner pada Kanal 7 dengan alasan valid (alasan terlalu singkat ditolak `HTTP 400`), mengeksekusi `fn_suspend_owner`, memutus seluruh koneksi kanal, menampilkan layar `OwnerSuspendedScreen` beserta alasan di browser Owner, memblokir pesan inbound (`account_suspended`), dan mencatat `SUSPEND_OWNER` ke `admin_audit_log`.<br>- `FR-14.6`: Sistem harus mengizinkan Admin Sistem memulihkan akun Owner dengan alasan valid melalui `fn_unsuspend_owner`, mengembalikan `status = 'active'`, menghapus `suspended_reason`, dan mencatat `UNSUSPEND_OWNER` secara *append-only* pada `admin_audit_log`. |

---

### 3.2 Use Case Diagram

Pemodelan Use Case Diagram pada Versi 2.0 menggunakan standar UML monokrom dengan pemisahan tegas antara **Aktor Primer** (sisi kiri), **Aktor Pendukung/Sistem** (sisi kanan), **Generalisasi / Inheritance Aktor** (panah segitiga berongga `--|>`) yang langsung disematkan pada setiap modul terkait, serta relasi ketergantungan **`<<include>>`** (wajib) dan **`<<extend>>`** (opsional/kondisional) tanpa use case ganda lintas modul.

#### 3.2.1 Use Case Diagram Modul Manajemen Autentikasi, Onboarding & Privasi Akun (UU PDP)

Menunjukkan akses autentikasi web oleh `Admin Sistem` dan `Owner Bisnis`, relasi `<<include>>` Google OAuth 2.0 (SSO) dan pembaruan profil saat onboarding, serta pemenuhan hak UU PDP (ekspor arsip `.zip` dan penghapusan akun permanen).

![Use Case Diagram 1 — Modul Manajemen Autentikasi, Onboarding & Privasi Akun](./diagrams/ucd-01-autentikasi.png)

#### 3.2.2 Use Case Diagram Modul Manajemen Kanal Bot, Hak Akses & Konfigurasi AI

Menunjukkan kapabilitas konfigurasi yang diwarisi `Owner Pro` dari `Owner Bisnis (Paket Free)` (tautan WA/Telegram, grup WA & moderasi anti-SARA, hak akses kontak, KB, jam operasional, Dual Persona Free + Simulasi Chat) serta pemilihan Preset Model AI & Multimodal eksklusif `Owner Pro`.

![Use Case Diagram 2 — Modul Manajemen Kanal Bot, Hak Akses & Konfigurasi AI](./diagrams/ucd-02-konfigurasi.png)

#### 3.2.3 Use Case Diagram Modul Sistem Percakapan AI (Dual Persona & Moderasi Grup)

Menunjukkan interaksi chat oleh `Pembeli`, `Anggota Grup`, dan `Owner Bisnis`, pemisahan layanan Admin Toko (KB Publik) vs konsultasi Asisten Bisnis (KB Internal & Web Search), penindakan moderasi konten grup anti-SARA (`<<extend>>`), pencatatan pertanyaan tak terjawab (`<<extend>>`), serta mekanisme fallback deterministik.

![Use Case Diagram 3 — Modul Sistem Percakapan AI](./diagrams/ucd-03-chat-ai.png)

#### 3.2.4 Use Case Diagram Modul Manajemen Penjadwalan, Google Calendar & Booking Pelanggan

Menunjukkan integrasi OAuth Google Calendar, pengelolaan jadwal tunggal & batch oleh `Owner Bisnis` dan `Anggota Grup (Assistant)` (Opsi B) dengan `<<include>>` pemeriksaan bentrok (*FreeBusy*) dan konfirmasi *fast-path*, booking 2-langkah oleh `Pembeli`, serta `System Scheduler` untuk pengingat otomatis.

![Use Case Diagram 4 — Modul Manajemen Penjadwalan, Google Calendar & Booking Pelanggan](./diagrams/ucd-04-jadwal.png)

#### 3.2.5 Use Case Diagram Modul Pembukuan Akuntansi & Laporan Keuangan (SAK EMKM) [Pro]

Fokus khusus pada domain akuntansi SAK EMKM bagi `Owner Pro`: inisialisasi & *self-healing resync* Workspace Google Sheets (01–05), pencatatan transaksi double-entry & ekstraksi nota OCR via 7 Tool MCP, perubahan/pembatalan via jurnal pembalik, analisis laporan keuangan & pajak, serta ekspor PDF (4 skala) dan Excel (15 tab).

![Use Case Diagram 5 — Modul Pembukuan Akuntansi & Laporan Keuangan SAK EMKM](./diagrams/ucd-05-keuangan.png)

#### 3.2.6 Use Case Diagram Modul Pembuatan Dokumen Bisnis, Kwitansi & Arsip Berversi (AI-First) [Pro]

Fokus khusus pada domain pembuatan dokumen administratif bisnis dan manajemen arsip berversi bagi `Owner Pro`: pembuatan kwitansi, invoice, surat penawaran, dan nota dari template (AI/Web) beserta pengiriman lampiran ke chat Owner, penyuntingan field isi dokumen, pemulihan versi sebelumnya (*revert*), rendering PDF/DOCX + snapshot versi, serta pencarian & pengunduhan riwayat arsip berversi.

![Use Case Diagram 6 — Modul Pembuatan Dokumen Bisnis, Kwitansi & Arsip Berversi](./diagrams/ucd-06-dokumen-bisnis.png)

#### 3.2.7 Use Case Diagram Modul Manajemen Langganan, Kredit USD & Ringkasan Beranda

Menunjukkan akses Beranda, status paket/saldo, perhitungan tarif IDR via `FX Oracle`, pembelian paket Pro oleh `Owner Bisnis`, top-up Kredit USD oleh `Owner Pro`, verifikasi webhook SHA-512 `Midtrans`, dan *graceful fallback* ke mode Free.

![Use Case Diagram 7 — Modul Manajemen Langganan, Kredit USD & Ringkasan Beranda](./diagrams/ucd-07-langganan-ringkasan.png)

#### 3.2.8 Use Case Diagram Modul Manajemen Platform Admin (7 Kanal Metadata-Only)

Menunjukkan `Admin Sistem` dalam mengelola ketujuh kanal operasional secara *metadata-only*, termasuk pengelolaan provider/preset AI (*Pure DB*), tarif & kurs FX, health/alert, serta penangguhan/pemulihan akun dengan `<<include>>` audit log *append-only*.

![Use Case Diagram 8 — Modul Manajemen Platform Admin](./diagrams/ucd-08-platform-admin.png)

### 3.3 Use Case Description (UCD)

Berikut adalah spesifikasi skenario rinci (*Use Case Description*) dengan pemetaan **1-to-1 untuk seluruh 42 *base use case*** lintas kedelapan modul sistem Meseid (sedangkan 21 sub-use case berelasi `<<include>>` dan `<<extend>>` dijelaskan secara terintegrasi di dalam alur skenario induknya):

#### 3.3.1 Modul Manajemen Autentikasi, Onboarding & Privasi Akun (UU PDP)

**UCD-AUT-01: Login dengan Akun Google**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Login dengan Akun Google | | |
| Process Owner | Owner Bisnis & Admin Sistem | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memungkinkan Owner Bisnis maupun Admin Sistem masuk ke website kontrol Meseid secara aman memakai akun Google OAuth 2.0 tanpa kata sandi lokal. | | |
| Overview | Pengguna membuka halaman login (/join-us) dan memilih "Masuk dengan Google". Sistem menjalankan autentikasi Google OAuth 2.0 (include: Autentikasi Google OAuth 2.0 (SSO)) dengan validasi parameter state anti-CSRF. Setelah identitas terverifikasi, sistem membuat/memuat entitas users & owners, menerbitkan cookie sesi HttpOnly bertanda tangan JWT, lalu mengarahkan pengguna ke /overview, /dashboard, atau /dashboard-admin sesuai perannya. | | |
| Cross Requirement | FR-01.1, FR-01.2, FR-01.3, FR-01.4, FR-14.5 | | |
| Actor | Owner Bisnis & Admin Sistem (aktor utama); Google OAuth 2.0 (aktor pendukung) | | |
| Preconditions | Pengguna memiliki akun Google aktif dan belum memiliki sesi login pada peramban. Layanan Google OAuth 2.0 dapat diakses. | | |
| Postconditions | Cookie sesi HttpOnly bertanda tangan JWT terbentuk dan pengguna berada pada dashboard sesuai peran (Owner atau Admin Sistem). | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Membuka halaman login (/join-us) dan memilih "Masuk dengan Google" | Menghasilkan parameter state anti-CSRF dan mengarahkan pengguna ke halaman persetujuan Google (include: Autentikasi Google OAuth 2.0 (SSO)). |
| | 2. | Memilih akun Google dan memberikan persetujuan izin dasar | Memvalidasi state, menukar kode otorisasi menjadi profil identitas terverifikasi, lalu mencocokkan email pada tabel users. |
| | 3. | - | Membuat entitas users dan owners secara otomatis apabila ini login pertama, lalu menerbitkan cookie sesi HttpOnly bertanda tangan JWT. |
| | 4. | - | Mengarahkan pengguna ke /overview (jika onboarding belum selesai), /dashboard (Owner aktif), atau /dashboard-admin (Admin Sistem dengan meseid_admin_ctx). |
| | 5. | Melihat halaman tujuan sesuai peran | - |
| Alternative Workflow | Jika akun Owner berstatus ditangguhkan (suspended), sistem tetap memuat sesi terbatas untuk menampilkan OwnerSuspendedScreen beserta alasan penangguhan sambil memblokir seluruh akses operasional. Jika Owner mencoba membuka /dashboard-admin, sistem menolak dengan HTTP 403 / pengalihan. | | |
| Exceptional Workflow | Jika pengguna membatalkan persetujuan di Google, parameter state tidak cocok, atau layanan Google tidak dapat dihubungi, sistem membatalkan proses tanpa membuat sesi dan menampilkan pesan error ramah pada halaman login. | | |

**UCD-AUT-02: Logout Sesi Web**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Logout Sesi Web | | |
| Process Owner | Owner Bisnis & Admin Sistem | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memungkinkan pengguna mengakhiri sesi aktif di website kontrol secara aman tanpa mengganggu layanan bot WhatsApp/Telegram yang sedang berjalan. | | |
| Overview | Pengguna menekan tombol Logout di dashboard. Sistem menghapus cookie sesi secara penuh dan mengarahkan pengguna ke halaman login. Akses ulang ke halaman privat wajib melalui login kembali. | | |
| Cross Requirement | FR-01.1, FR-01.5 | | |
| Actor | Owner Bisnis & Admin Sistem (aktor utama) | | |
| Preconditions | Pengguna sudah login dan memiliki sesi aktif di website kontrol. | | |
| Postconditions | Cookie sesi terhapus penuh dan pengguna diarahkan ke halaman login. Sesi bot WhatsApp/Telegram tetap berjalan normal. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Memilih tombol "Logout" pada dashboard | Menerima permintaan POST /api/auth/logout dan menghapus cookie sesi secara penuh. |
| | 2. | - | Mengarahkan pengguna kembali ke halaman login. |
| | 3. | Melihat halaman login | - |
| Alternative Workflow | Jika pengguna yang belum login atau sesinya telah kedaluwarsa mencoba membuka halaman terproteksi, sistem langsung mengalihkannya ke halaman login. | | |
| Exceptional Workflow | Jika koneksi jaringan terputus sementara saat logout, state sesi pada sisi klien tetap dibersihkan dan permintaan berikutnya ke API ditolak hingga login ulang. | | |

**UCD-AUT-03: Menyelesaikan Onboarding Usaha Baru**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Menyelesaikan Onboarding Usaha Baru | | |
| Process Owner | Owner Bisnis | | |
| Date Created | 30 November 2026 | | |
| Purpose | Melengkapi identitas usaha, nomor WhatsApp pribadi Owner, zona waktu IANA, personalisasi awal, dan Knowledge Base dasar agar bot memiliki konteks bisnis yang akurat. | | |
| Overview | Owner baru mengisi form onboarding di /overview yang mencakup pembaruan profil, nomor WA, dan zona waktu (include: Memperbarui Profil, Nomor WA & Zona Waktu). Sistem memvalidasi isian, menyimpannya secara atomik, menandai onboarding_completed = true, dan mendaftarkan nomor WA Owner sebagai kontak terlindungi. Owner juga dapat memperbarui profil, menyinkronkan zona waktu browser, atau mengganti nomor WA pribadinya kapan saja dari tab Pengaturan. | | |
| Cross Requirement | FR-02.1, FR-02.2, FR-02.3, FR-02.4, FR-02.5, FR-13.1 | | |
| Actor | Owner Bisnis (aktor utama) | | |
| Preconditions | Owner sudah login ke website kontrol melalui Google OAuth 2.0. | | |
| Postconditions | Profil usaha, zona waktu IANA, dan nomor WA Owner tersimpan serta dinormalisasi (08/+62/62). Hak pengenalan Owner/Asisten segera aktif pada nomor tersebut dan onboarding_completed bernilai true. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Membuka halaman /overview (onboarding) atau tab Pengaturan | Menampilkan form profil bisnis (nama usaha, jenis usaha, deskripsi, nomor WA Owner, zona waktu IANA, personalisasi awal, dan KB dasar) yang sudah ter-pre-fill dari PostgreSQL. |
| | 2. | Mengisi atau memperbarui data profil lalu menekan "Simpan" | Memvalidasi seluruh kolom wajib, format nomor telepon, dan validitas zona waktu IANA (include: Memperbarui Profil, Nomor WA & Zona Waktu). |
| | 3. | - | Menyimpan perubahan secara atomik, menormalisasi nomor WA Owner, memindahkan proteksi whitelist & hak Asisten ke nomor baru, dan mencabut hak Owner dari nomor lama bila berubah. |
| | 4. | Melihat notifikasi berhasil dan masuk ke Dashboard Owner | Menampilkan BotUnconfiguredBanner jika belum ada kanal WA/Telegram yang berstatus connected. |
| Alternative Workflow | Jika zona waktu browser berbeda dengan profil default Asia/Jakarta, sistem menawarkan tombol sinkronisasi zona waktu satu-klik. | | |
| Exceptional Workflow | Jika kolom wajib kosong, format nomor telepon tidak valid, atau zona waktu bukan format IANA yang sah, sistem menolak dengan HTTP 400 beserta pesan validasi per kolom tanpa menyimpan data. | | |

**UCD-AUT-04: Mengekspor Arsip Data Pribadi (.zip)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Mengekspor Arsip Data Pribadi (.zip) | | |
| Process Owner | Owner Bisnis | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memenuhi hak portabilitas dan akses subjek data berdasarkan UU No. 27 Tahun 2022 (UU PDP) bagi Owner untuk mengunduh salinan lengkap datanya. | | |
| Overview | Melalui tab Pengaturan, Owner meminta ekspor data pribadi (GET /api/owner/account/export). Sistem menanyakan seluruh data milik tenant tersebut di bawah isolasi PostgreSQL RLS meseid_owner_ctx lalu mengemas profil, Knowledge Base, jadwal, dan log menjadi arsip .zip siap unduh. | | |
| Cross Requirement | FR-13.2 | | |
| Actor | Owner Bisnis (aktor utama) | | |
| Preconditions | Owner sudah login ke website kontrol dan membuka tab Pengaturan. | | |
| Postconditions | Berkas arsip .zip berisi seluruh salinan data milik tenant tersebut berhasil diunduh ke perangkat Owner tanpa menyertakan data tenant lain. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Membuka tab Pengaturan dan memilih "Ekspor Data Pribadi (.zip)" | Memverifikasi sesi Owner aktif dan menjalankan query agregasi data tenant di bawah isolasi RLS meseid_owner_ctx. |
| | 2. | - | Mengemas seluruh data profil, Knowledge Base, jadwal, dan log milik Owner menjadi berkas arsip .zip terstruktur. |
| | 3. | Mengunduh arsip .zip ke perangkat | Mengalirkan berkas .zip dengan header unduhan yang aman. |
| Alternative Workflow | Jika Owner belum memiliki jadwal atau riwayat percakapan, arsip .zip tetap dihasilkan berisi berkas metadata profil dan daftar kosong yang valid. | | |
| Exceptional Workflow | Jika terjadi kegagalan sistem saat pengemasan arsip, sistem mencatat error pada system_logs dan menampilkan pesan gagal yang jelas tanpa mengekspos data parsial. | | |

**UCD-AUT-05: Menghapus Akun Permanen (UU PDP)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Menghapus Akun Permanen (UU PDP) | | |
| Process Owner | Owner Bisnis | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memenuhi hak penghapusan data (Right to Erasure) berdasarkan UU No. 27 Tahun 2022 (UU PDP) bagi Owner untuk menghapus akun dan seluruh datanya secara permanen. | | |
| Overview | Melalui tab Pengaturan, Owner mengajukan penghapusan akun permanen (DELETE /api/owner/account) dengan konfirmasi eksplisit. Sistem memutus seluruh sesi aktif bot WhatsApp dan Telegram pada gateway bot, mengeksekusi prosedur delete_owner_data secara atomik, menghapus cookie sesi autentikasi, dan mengarahkan pengguna ke halaman utama. | | |
| Cross Requirement | FR-13.3 | | |
| Actor | Owner Bisnis (aktor utama); WhatsApp / Telegram (aktor pendukung) | | |
| Preconditions | Owner sudah login ke website kontrol dan membuka tab Pengaturan. | | |
| Postconditions | Seluruh sesi bot WhatsApp/Telegram terputus, seluruh data tenant dihapus atau dianonimkan permanen melalui delete_owner_data, dan sesi autentikasi berakhir. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Membuka tab Pengaturan dan memilih "Hapus Akun Permanen" | Menampilkan dialog peringatan dampak penghapusan permanen dan meminta input konfirmasi eksplisit. |
| | 2. | Memasukkan konfirmasi eksplisit dan menekan "Konfirmasi Hapus" | Memvalidasi konfirmasi, lalu memutus seluruh sesi aktif WhatsApp dan Telegram milik Owner pada Bot Gateway. |
| | 3. | - | Mengeksekusi prosedur delete_owner_data di PostgreSQL secara atomik dan menghapus cookie sesi autentikasi. |
| | 4. | Diarahkan ke halaman utama dengan akun terhapus permanen | - |
| Alternative Workflow | Jika Owner membatalkan pada dialog konfirmasi penghapusan akun, tidak ada sesi bot maupun data tenant yang dihapus. | | |
| Exceptional Workflow | Jika terjadi kegagalan saat memutus sesi bot atau transaksi penghapusan gagal, sistem membatalkan transaksi secara atomik, mencatat error pada system_logs, dan memberi tahu Owner agar mencoba kembali. | | |

#### 3.3.2 Modul Manajemen Kanal Bot, Hak Akses & Konfigurasi AI

**UCD-KNF-01: Menautkan & Memutus Bot WhatsApp (QR)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Menautkan & Memutus Bot WhatsApp (QR) | | |
| Process Owner | Owner Bisnis | | |
| Date Created | 30 November 2026 | | |
| Purpose | Menghubungkan nomor WhatsApp bisnis ke sesi multi-tenant khusus Owner (owner_<id>) melalui scan QR dengan perlindungan anti-pembajakan nomor antar-tenant, serta memutus koneksi bila diperlukan. | | |
| Overview | Owner membuka tab Kanal dan meminta QR WhatsApp. Setelah dipindai dari aplikasi WhatsApp, sistem memvalidasi tidak ada konflik nomor lintas tenant (include: Validasi Konflik Nomor WA Antar-Tenant), menyimpan kredensial Baileys di Redis (wa:session:owner_<id>), memperbarui status menjadi connected, dan menyinkronkan grup awal. Owner juga dapat mereset QR atau memutus koneksi kapan saja. | | |
| Cross Requirement | FR-03.1, FR-03.2, FR-03.3, FR-03.4, FR-03.5, FR-03.6, FR-03.7 | | |
| Actor | Owner Bisnis (aktor utama); WhatsApp (aktor pendukung) | | |
| Preconditions | Owner sudah login ke website kontrol dan memiliki nomor WhatsApp aktif pada ponsel. | | |
| Postconditions | Sesi WhatsApp owner_<id> tersimpan di Redis, status channel_connections menjadi connected (atau disconnected bila diputus), dan bot siap menerima pesan. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Membuka tab Kanal dan memilih "Tautkan WhatsApp" | Meminta sesi QR khusus owner_<id> ke Bot Gateway (tanpa pernah menggunakan sesi default) dan menampilkan kode QR. |
| | 2. | Memindai QR melalui menu Perangkat Tertaut di WhatsApp | Menjalankan validasi konflik nomor lintas tenant (include: Validasi Konflik Nomor WA Antar-Tenant) terhadap database dan in-memory registry. |
| | 3. | - | Menyimpan kredensial Baileys pada kunci Redis wa:session:owner_<id>, memperbarui status database menjadi connected, dan menyinkronkan grup WA awal. |
| | 4. | Melihat status kanal WhatsApp "Terhubung" secara real-time (atau menekan "Putuskan Koneksi") | Jika diputus, sistem menghentikan sesi pada gateway bot, membersihkan kredensial Redis/disk, dan mengubah status menjadi disconnected. |
| Alternative Workflow | Jika Owner yang sama menghubungkan ulang nomor miliknya sendiri, sistem mengenali kesamaan owner_id (seamless reconnect) dan menggantikan soket lama secara bersih tanpa error konflik. | | |
| Exceptional Workflow | Jika nomor WA sudah tertaut pada akun Owner lain, sistem memutus pairing tidak sah, mengirim peringatan keamanan, dan menjaga sesi pemilik asli tetap aktif. Jika QR kedaluwarsa (timeout 408), sistem menahan loop reconnect dan menyediakan tombol Reset QR. Jika perangkat logout permanen dari HP (401/403), status otomatis berubah menjadi disconnected. | | |

**UCD-KNF-02: Mengonfigurasi Grup WA & Aturan Moderasi Anti-SARA**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Mengonfigurasi Grup WA & Aturan Moderasi Anti-SARA | | |
| Process Owner | Owner Bisnis | | |
| Date Created | 30 November 2026 | | |
| Purpose | Menyinkronkan daftar grup WhatsApp yang diikuti bot, menentukan grup mana yang diaktifkan beserta perannya (admin vs assistant), serta menetapkan kebijakan moderasi konten anti-SARA. | | |
| Overview | Owner menyinkronkan daftar grup WhatsApp (@g.us) secara idempotent dengan status awal disabled (termasuk dukungan LID Baileys v7), mengaktifkan grup tertentu, menetapkan peran grup (admin untuk KB Publik saja atau assistant untuk akses internal & kalender Opsi B), serta memilih mode moderasi anti-SARA (Strict berbasis leksikon atau Smart AI dengan instruksi kustom). | | |
| Cross Requirement | FR-05.4, FR-05.5, FR-05.6, FR-05.7 | | |
| Actor | Owner Bisnis (aktor utama); WhatsApp (aktor pendukung) | | |
| Preconditions | Owner sudah login dan kanal WhatsApp berstatus connected serta bot sudah tergabung di minimal satu grup. | | |
| Postconditions | Daftar grup tersinkronisasi, status aktif/nonaktif, peran grup (admin/assistant), dan mode moderasi anti-SARA tersimpan pada channel_access_rules dan langsung berlaku. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Membuka bagian Grup Usaha pada tab Kanal dan menekan "Sinkronkan Grup WhatsApp" | Meminta Bot Gateway membaca seluruh grup @g.us yang diikuti bot (termasuk pemetaan LID Baileys v7) dan menyimpannya secara idempotent dengan status awal disabled. |
| | 2. | Mengaktifkan grup yang diinginkan dan memilih peran grup (admin atau assistant) | Menyimpan status aktif serta batasan hak akses peran grup ke PostgreSQL. |
| | 3. | Memilih mode moderasi anti-SARA (Off, Strict, atau Smart AI + instruksi kustom bisnis) lalu menekan "Simpan" | Menyimpan konfigurasi moderasi grup agar langsung diterapkan pada pesan teks dan Voice Note grup berikutnya. |
| | 4. | Melihat status grup dan badge moderasi diperbarui | - |
| Alternative Workflow | Grup baru yang mengundang bot otomatis terdeteksi namun berstatus disabled hingga Owner mengaktifkannya secara eksplisit. | | |
| Exceptional Workflow | Jika sesi WhatsApp sedang disconnected saat sinkronisasi manual ditekan, sistem menampilkan peringatan untuk menautkan ulang WhatsApp tanpa menghapus daftar grup yang sudah tersimpan. | | |

**UCD-KNF-03: Menautkan Bot Telegram & Verifikasi OTP Owner**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Menautkan Bot Telegram & Verifikasi OTP Owner | | |
| Process Owner | Owner Bisnis | | |
| Date Created | 30 November 2026 | | |
| Purpose | Menghubungkan Bot Telegram milik Owner dan mengikat akun Telegram pribadi Owner secara aman memakai kode OTP sekali pakai. | | |
| Overview | Owner memasukkan token bot dari @BotFather pada tab Kanal. Sistem memvalidasi token ke Telegram Bot API, mengenkripsi dan menyimpannya, lalu mendaftarkan instance bot (Grammy). Selanjutnya Owner meminta kode OTP sekali pakai dan mengirim /otp <kode> di chat pribadi ke bot untuk mengikat telegram_owner_chat_id dan mendapatkan hak akses Asisten Bisnis. | | |
| Cross Requirement | FR-04.1, FR-04.2, FR-04.3, FR-04.4 | | |
| Actor | Owner Bisnis (aktor utama); Telegram (aktor pendukung) | | |
| Preconditions | Owner sudah login dan telah membuat bot di Telegram melalui @BotFather. | | |
| Postconditions | Token bot terenkripsi di channel_connections, bot berstatus Terhubung, dan telegram_owner_chat_id terikat sebagai akun Owner terlindungi. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Memasukkan token Bot Telegram di tab Kanal dan menekan "Verifikasi" | Memvalidasi token ke Telegram Bot API serta memeriksa token belum dipakai tenant lain. |
| | 2. | - | Mengenkripsi token pada channel_connections, mendaftarkan instance bot pada apps/bot (Grammy), dan menampilkan status Terhubung. |
| | 3. | Menekan "Buat Kode OTP" lalu mengirim /otp <kode> di chat pribadi ke bot Telegram | Memverifikasi kecocokan dan masa berlaku kode pada channel_link_codes. |
| | 4. | - | Mengikat telegram_owner_chat_id, menandai akun Telegram Owner sebagai kontak terlindungi, dan membalas konfirmasi di chat. |
| Alternative Workflow | Owner dapat memutus atau mengganti token bot Telegram kapan saja melalui tab Kanal. | | |
| Exceptional Workflow | Jika token tidak valid atau sudah diklaim tenant lain, sistem menolak pendaftaran. Jika perintah /otp dikirim dengan kode salah/kedaluwarsa atau dikirim di dalam grup Telegram, sistem menolak verifikasi dan tidak memberikan hak akses Asisten. | | |

**UCD-KNF-04: Mengatur Hak Akses Kontak (Whitelist/Blacklist)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Mengatur Hak Akses Kontak (Whitelist/Blacklist) | | |
| Process Owner | Owner Bisnis | | |
| Date Created | 30 November 2026 | | |
| Purpose | Mengendalikan siapa saja kontak pribadi yang boleh dilayani bot (open, whitelist, atau blacklist), melindungi nomor/ID milik Owner sendiri, serta menganalisis profil perilaku kontak bila diperlukan. | | |
| Overview | Owner memilih mode akses pelanggan (open, whitelist, atau blacklist), menambah atau mengubah status kontak (active/blocked) sambil nomor Owner tetap terkunci terlindungi. Owner juga dapat memicu analisis profil perilaku kontak dari riwayat percakapan (extend: Menganalisis Profil Perilaku Kontak). | | |
| Cross Requirement | FR-05.1, FR-05.2, FR-05.3, FR-05.8 | | |
| Actor | Owner Bisnis (aktor utama); AI Provider (aktor pendukung untuk analisis perilaku) | | |
| Preconditions | Owner sudah login ke website kontrol. | | |
| Postconditions | Mode akses pelanggan, status tiap kontak, dan ringkasan perilaku kontak (bila dijalankan) tersimpan pada channel_access_rules dan langsung berlaku pada chat masuk. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Membuka pengaturan Hak Akses Kontak pada tab Kanal dan memilih mode akses (Open / Whitelist / Blacklist) | Menampilkan daftar kontak pribadi beserta nomor/ID Owner yang terkunci terlindungi. |
| | 2. | Menambah nomor kontak baru atau mengubah status kontak menjadi active atau blocked | Memvalidasi bahwa target bukan nomor/ID milik Owner sendiri lalu menyimpan aturan ke channel_access_rules. |
| | 3. | (Opsional) Menekan "Analisis Perilaku Kontak" pada kontak tertentu | Mengevaluasi riwayat percakapan kontak via AI Provider (extend: Menganalisis Profil Perilaku Kontak) dengan mengunci akun Free/kehabisan kredit ke model gratis, lalu menyimpan ringkasannya. |
| | 4. | Melihat daftar aturan akses dan ringkasan perilaku kontak terbarui | - |
| Alternative Workflow | Kontak berstatus blocked selalu diabaikan oleh bot meskipun mode akses sedang open. Pada mode whitelist, hanya kontak active (dan Owner) yang dilayani. | | |
| Exceptional Workflow | Jika permintaan mencoba menghapus atau mem-blacklist nomor WA/ID Telegram milik Owner sendiri, sistem menolak mutasi tersebut dan mempertahankan status Owner tetap aktif dan terlindungi. | | |

**UCD-KNF-05: Mengelola Knowledge Base (Publik/Internal & Foto)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Mengelola Knowledge Base (Publik/Internal & Foto) | | |
| Process Owner | Owner Bisnis | | |
| Date Created | 30 November 2026 | | |
| Purpose | Menyediakan sumber kebenaran (single source of truth) produk, harga, FAQ, SOP internal, dan foto katalog agar bot menjawab akurat tanpa halusinasi. | | |
| Overview | Owner menambah, mengubah, menghapus, atau mengimpor massal (CSV/batch) entri Knowledge Base beserta penanda is_internal (Publik vs Internal) dan lampiran foto produk. Owner juga dapat meninjau pertanyaan Pembeli yang belum terjawab lalu menandainya selesai setelah melengkapi KB (extend: Meninjau & Menyelesaikan Pertanyaan Tak Terjawab). | | |
| Cross Requirement | FR-06.1, FR-06.2, FR-06.3, FR-06.4, FR-06.5 | | |
| Actor | Owner Bisnis (aktor utama) | | |
| Preconditions | Owner sudah login ke website kontrol. | | |
| Postconditions | Entri KB dan lampiran foto tersimpan terisolasi RLS pada knowledge_base & knowledge_base_media; pertanyaan tak terjawab tertandai resolved bila ditindaklanjuti. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Membuka tab Knowledge Base dan memilih tambah entri / edit / impor CSV | Menampilkan form kategori, judul, isi, penanda Publik vs Internal (is_internal), serta unggah lampiran foto produk. |
| | 2. | Mengisi konten KB, mengunggah foto (opsional), lalu menekan "Simpan" | Memvalidasi input dan menyimpan ke knowledge_base serta knowledge_base_media di bawah isolasi RLS tenant. |
| | 3. | (Opsional) Membuka daftar Pertanyaan Tak Terjawab, menambah jawabannya ke KB, lalu menekan "Selesai" | Menandai entri unanswered_questions sebagai resolved dan menautkannya ke entri KB terkait (extend: Meninjau & Menyelesaikan Pertanyaan Tak Terjawab). |
| | 4. | Melihat daftar KB dan status pertanyaan tak terjawab terbarui | - |
| Alternative Workflow | Entri KB bertanda is_internal = true hanya disuntikkan ke persona Asisten Bisnis (Owner) dan disaring penuh dari persona Admin Toko (Pembeli). | | |
| Exceptional Workflow | Jika format CSV/file gambar tidak valid atau melebihi batas ukuran, sistem menolak unggahan dengan pesan kesalahan yang jelas tanpa mengubah entri lama. | | |

**UCD-KNF-06: Mengatur Jam Operasional & Hari Libur**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Mengatur Jam Operasional & Hari Libur | | |
| Process Owner | Owner Bisnis | | |
| Date Created | 30 November 2026 | | |
| Purpose | Menentukan jadwal buka/tutup bisnis harian dan hari libur pengecualian agar Admin Toko dapat menyampaikan status operasional dan jadwal buka berikutnya secara akurat kepada Pembeli. | | |
| Overview | Owner membuka tab Jam Operasional untuk mengatur jam buka dan tutup per hari (Senin–Minggu) serta mendaftarkan tanggal pengecualian atau hari libur khusus. Sistem menyimpan konfigurasi mengacu pada zona waktu IANA milik Owner agar langsung digunakan saat melayani chat Pembeli dan pemeriksaan slot booking. | | |
| Cross Requirement | FR-08.4, FR-09.5 | | |
| Actor | Owner Bisnis (aktor utama) | | |
| Preconditions | Owner sudah login ke website kontrol dan zona waktu IANA profil telah ditetapkan. | | |
| Postconditions | Jadwal operasional harian dan daftar hari libur tersimpan pada konfigurasi business_hours milik tenant dan segera aktif pada layanan Admin Toko serta booking. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Membuka tab Jam Operasional pada Dashboard Owner | Menampilkan jadwal buka/tutup harian (Senin–Minggu), zona waktu IANA aktif, dan daftar tanggal hari libur/pengecualian. |
| | 2. | Mengatur jam buka/tutup, menandai hari tutup, atau menambahkan tanggal libur khusus | Memvalidasi format jam (jam tutup lebih akhir dari jam buka) dan validitas tanggal pengecualian. |
| | 3. | Menekan tombol "Simpan Jam Operasional" | Menyimpan konfigurasi business_hours ke PostgreSQL secara atomik. |
| | 4. | Melihat konfirmasi penyimpanan berhasil | - |
| Alternative Workflow | Owner dapat mengaktifkan atau menonaktifkan hari tertentu sewaktu-waktu tanpa menghapus jam default hari lainnya. | | |
| Exceptional Workflow | Jika jam tutup lebih awal atau sama dengan jam buka pada hari yang aktif, sistem menolak penyimpanan dengan pesan validasi HTTP 400. | | |

**UCD-KNF-07: Mengonfigurasi Dual Persona & Preset Model Free**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Mengonfigurasi Dual Persona & Preset Model Free | | |
| Process Owner | Owner Bisnis (Paket Free) | | |
| Date Created | 30 November 2026 | | |
| Purpose | Menentukan identitas, gaya bahasa, aturan khusus, bahasa balasan, dan preset model AI tier Free secara terpisah untuk persona Asisten Bisnis dan Admin Toko, serta mengujinya melalui simulasi chat. | | |
| Overview | Owner mengonfigurasi persona Asisten Bisnis dan Admin Toko secara terpisah pada tab Persona Bot, termasuk pengaturan bahasa balasan (Auto-Mirroring atau Mode Strict) dan pemilihan preset model bertier Free. Owner juga dapat menguji hasil konfigurasi secara lokal sebelum dipakai pelanggan melalui Simulasi Chat (extend: Menjalankan Simulasi Chat Persona Bot). | | |
| Cross Requirement | FR-07.1, FR-07.2, FR-07.3, FR-07.4, FR-07.5 | | |
| Actor | Owner Bisnis (Paket Free) — diwarisi oleh Owner Pro (aktor utama); AI Provider (aktor pendukung untuk simulasi chat) | | |
| Preconditions | Owner sudah login ke website kontrol. | | |
| Postconditions | Konfigurasi Dual Persona dan preset model Free tersimpan pada bot_configs dan langsung berlaku tanpa restart server. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Membuka tab Persona Bot dan memilih sub-panel Asisten Pemilik atau Admin Toko | Memuat konfigurasi nama bot, gaya bicara, aturan khusus, bahasa balasan (responseLanguage), dan daftar preset model AI (Pure DB). |
| | 2. | Mengubah identitas/instruksi persona, memilih bahasa (Auto-Mirroring atau Strict), dan memilih preset model bertier Free lalu menekan "Simpan" | Memvalidasi hak akses tier model dan menyimpan konfigurasi Dual Persona ke tabel bot_configs. |
| | 3. | (Opsional) Mengetik pesan uji pada panel Simulasi Chat dengan memilih persona Asisten atau Admin | Mengeksekusi pipeline AI secara lokal sesuai KB & preset terpilih tanpa mengirim pesan keluar ke WhatsApp/Telegram (extend: Menjalankan Simulasi Chat Persona Bot). |
| | 4. | Melihat pratinjau balasan bot dan notifikasi penyimpanan berhasil | - |
| Alternative Workflow | Jika responseLanguage kosong atau bernilai auto, bot otomatis menyesuaikan bahasa balasan dengan bahasa pengirim (Auto-Mirroring). | | |
| Exceptional Workflow | Jika Owner paket Free mencoba memilih preset model bertier Pro melalui UI atau API, sistem menandainya is_accessible = false dan menolak dengan HTTP 403 Forbidden. | | |

**UCD-KNF-08: Memilih Preset Model AI & Multimodal (Pro)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Memilih Preset Model AI & Multimodal (Pro) | | |
| Process Owner | Owner Pro | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memungkinkan Owner berlangganan Pro memanfaatkan preset model AI berkemampuan tinggi, transkripsi audio (Voice Note), analisis gambar (Vision/OCR), dan pencarian web real-time pada persona botnya. | | |
| Overview | Owner Pro membuka tab Persona Bot dan memilih preset model bertier Pro dari katalog ai_model_presets (Pure DB) untuk persona Asisten Bisnis maupun Admin Toko. Sistem memverifikasi status langganan Pro aktif dan mengaktifkan kapabilitas lanjutan (supports_audio, supports_vision, supports_web_search) sesuai preset terpilih. | | |
| Cross Requirement | FR-07.1, FR-07.2, FR-07.5, FR-08.3 | | |
| Actor | Owner Pro — mewarisi Owner Bisnis (aktor utama) | | |
| Preconditions | Owner sudah login dan berstatus langganan Pro aktif (Pro Saldo atau Pro Unlimited). | | |
| Postconditions | Preset model AI Pro tersimpan pada bot_configs dan seluruh kapabilitas multimodal serta web search preset tersebut langsung aktif pada pipeline chat. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Owner Pro membuka tab Persona Bot pada Dashboard Owner | Memuat katalog preset model AI (Pure DB) dengan seluruh preset tier Free maupun Pro bertanda is_accessible = true. |
| | 2. | Memilih preset model bertier Pro (dengan indikator dukungan Audio, Vision, atau Web Search) untuk Asisten dan/atau Admin lalu menekan "Simpan" | Memverifikasi status langganan Pro aktif dan validitas preset_code pada ai_model_presets. |
| | 3. | - | Menyimpan preset terpilih pada bot_configs sehingga langsung dipakai pada permintaan chat, OCR, dan transkripsi Voice Note berikutnya. |
| | 4. | Melihat badge preset Pro aktif pada tab Persona Bot | - |
| Alternative Workflow | Apabila masa aktif Pro berakhir atau saldo Pro Saldo mencapai $0, sistem menjalankan graceful fallback ke preset gratis tanpa mengganggu operasional dasar. | | |
| Exceptional Workflow | Jika akun berstatus Free mengirim permintaan API langsung untuk memilih preset bertier Pro, backend menolak tegas dengan HTTP 403 Forbidden. | | |

#### 3.3.3 Modul Sistem Percakapan AI (Dual Persona & Moderasi Grup)

**UCD-CHT-01: Bertanya Produk & Info Toko (Admin Toko / KB Publik)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Bertanya Produk & Info Toko (Admin Toko / KB Publik) | | |
| Process Owner | Pembeli & Anggota Grup | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memberikan layanan pelanggan otomatis 24/7 yang ramah, faktual berbasis Knowledge Base Publik dan jam operasional, serta aman dari prompt injection. | | |
| Overview | Pembeli mengirim pesan multimodal (teks, foto, voice note, atau pesan reply) ke nomor bot WhatsApp/Telegram. Sistem menjalankan identifikasi pengirim, ChatPacer & isolasi 6-lapis (include: Identifikasi Pengirim, ChatPacer & Isolasi 6-Lapis), memeriksa aturan akses dan jam operasional, lalu menjalankan DiscussionOrchestrator (Generator + Guardrail hingga 2 putaran) hanya menggunakan KB Publik. Jika pertanyaan tidak ada di KB atau gagal audit keamanan, sistem mencatatnya otomatis (extend: Mencatat Pertanyaan Tak Terjawab Otomatis); jika AI gagal atau kuota habis, sistem menjalankan fallback (extend: Menjalankan Fallback Saat AI Gagal / Kuota Habis). | | |
| Cross Requirement | FR-05.2, FR-05.3, FR-06.2, FR-06.4, FR-06.5, FR-08.1, FR-08.2, FR-08.3, FR-08.4, FR-08.5, FR-08.6 | | |
| Actor | Pembeli & Anggota Grup (aktor utama); WhatsApp, Telegram & AI Provider (aktor pendukung) | | |
| Preconditions | Kanal WhatsApp atau Telegram Owner berstatus connected dan pengirim diizinkan oleh aturan akses. | | |
| Postconditions | Pembeli menerima jawaban rapi (beserta lampiran foto KB jika relevan). Riwayat tersimpan terisolasi 6-lapis dan biaya tercatat pada token_usage_logs. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Pembeli mengirim satu atau beberapa pesan beruntun (teks/foto/VN/reply) ke bot | ChatPacer menahan dan menggabungkan pesan dalam jendela 15–20 detik, lalu mengirim ke /api/chat/inbound (include: Identifikasi Pengirim, ChatPacer & Isolasi 6-Lapis). |
| | 2. | - | InboundRecorder memvalidasi idempotensi; OwnerResolver & AccessGate memverifikasi status tenant aktif, identitas Pembeli (persona admin), dan aturan whitelist/blacklist. |
| | 3. | - | MediaPreprocessor mentranskripsikan audio / mengoptimasi foto dan mengekstrak pesan kutipan (QuotedMessageExtractor). |
| | 4. | - | DiscussionOrchestrator menghasilkan jawaban dari KB Publik + jam operasional, melakukan audit Guardrail & pembersihan CoT (AiCotCleaner), serta memilih lampiran media KB bila relevan. |
| | 5. | Membaca balasan dan melihat foto katalog (jika ada) | Mengirim balasan terformat (tipografi WA / HTML Telegram) ke percakapan asal. |
| Alternative Workflow | Jika Pembeli menghubungi di luar jam operasional atau hari libur, sistem menyampaikan status toko tutup beserta jadwal buka berikutnya. Jika informasi tidak ada di KB atau gagal lolos audit keamanan putaran 2, sistem membalas sopan tanpa mengarang dan mencatatnya ke unanswered_questions (extend: Mencatat Pertanyaan Tak Terjawab Otomatis). | | |
| Exceptional Workflow | Jika AI Provider gagal merespons atau kuota harian/saldo habis, sistem menjalankan fallback deterministik (extend: Menjalankan Fallback Saat AI Gagal / Kuota Habis) tanpa menampilkan error teknis. Jika Pembeli mencoba prompt injection atau mencatat keuangan, Guardrail dan filter pipeline menolaknya. | | |

**UCD-CHT-02: Berinteraksi dengan Bot di Grup Aktif**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Berinteraksi dengan Bot di Grup Aktif | | |
| Process Owner | Anggota Grup | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memungkinkan bot membantu percakapan pada grup WhatsApp/Telegram yang diaktifkan Owner sesuai peran grup (admin/assistant) sekaligus menjaga etika grup dari ujaran SARA/kasar. | | |
| Overview | Anggota Grup mengirim pesan teks atau Voice Note pada grup yang telah diaktifkan Owner. Jika moderasi grup aktif (Strict atau Smart AI), sistem memeriksa pelanggaran kata terlarang dan menindaknya dengan strike serta peringatan @user (extend: Menindak Pelanggaran Konten Grup (Anti-SARA)). Untuk pertanyaan normal yang memicu/me-mention bot, sistem membalas sesuai peran grup (admin = KB Publik saja; assistant = akses internal grup). | | |
| Cross Requirement | FR-05.4, FR-05.5, FR-05.6, FR-05.7, FR-08.1, FR-08.6, FR-09.6 | | |
| Actor | Anggota Grup (aktor utama); WhatsApp, Telegram & AI Provider (aktor pendukung) | | |
| Preconditions | Bot tergabung di grup dan Owner telah mengaktifkan grup beserta peran & mode moderasinya. | | |
| Postconditions | Pelanggaran tercatat di moderation_violation_logs & moderation_sender_strikes (bila melanggar), atau balasan rapi terkirim ke JID grup yang valid. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Anggota Grup mengirim pesan teks atau Voice Note di grup | Sistem memeriksa status grup aktif dan menormalisasi isi pesan (termasuk transkripsi VN pada model audio dan normalisasi leetspeak/unicode). |
| | 2. | - | Jika moderasi aktif, sistem memeriksa kecocokan leksikon anti-SARA (Strict) atau memverifikasi konteks melalui AiContextVerifier (Smart AI) untuk menindak pelanggaran (extend: Menindak Pelanggaran Konten Grup (Anti-SARA)). |
| | 3. | - | Jika tidak melanggar dan bot di-mention/dipicu sesuai aturan, sistem memproses balasan dengan peran grup (admin = KB Publik saja; assistant = akses internal grup). |
| | 4. | Menerima balasan atau peringatan moderasi dengan mention @user di grup | Mengirim balasan/peringatan ke JID grup yang valid. |
| Alternative Workflow | Pada mode Smart AI, kata yang secara leksikal sensitif tetapi diizinkan oleh instruksi konteks bisnis (mis. konteks petshop) lolos tanpa strike. | | |
| Exceptional Workflow | Jika grup masih berstatus disabled, seluruh pesan dan mention diabaikan total. Jika anggota pada grup berperan admin mencoba mengakses kalender atau data keuangan Owner, sistem menolaknya (Kebijakan Opsi B). | | |

**UCD-CHT-03: Berkonsultasi Asisten Bisnis (KB Internal & Web Search)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Berkonsultasi Asisten Bisnis (KB Internal & Web Search) | | |
| Process Owner | Owner Bisnis | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memberikan pendampingan bisnis privat bagi Owner melalui WhatsApp/Telegram yang memiliki akses penuh ke Knowledge Base Publik & Internal serta pencarian web real-time. | | |
| Overview | Owner mengirim pertanyaan bisnis, SOP internal, atau permintaan riset (teks, foto, voice note, atau reply) dari nomor WA / akun Telegram tertaut. Sistem menjalankan identifikasi pengirim, ChatPacer & isolasi 6-lapis (include: Identifikasi Pengirim, ChatPacer & Isolasi 6-Lapis), mengenali pengirim sebagai Owner (persona assistant), menyuntikkan KB Publik + KB Internal (SOP, HPP, catatan rahasia), serta mengaktifkan pencarian web real-time bila preset mendukung. | | |
| Cross Requirement | FR-06.3, FR-07.5, FR-08.1, FR-08.2, FR-08.3, FR-08.5, FR-08.6 | | |
| Actor | Owner Bisnis (aktor utama); WhatsApp, Telegram & AI Provider (aktor pendukung) | | |
| Preconditions | Nomor WA atau akun Telegram Owner sudah tertaut ke akun web dan status akun aktif. | | |
| Postconditions | Owner menerima jawaban atau analisis terstruktur yang bebas artefak reasoning (AiCotCleaner) dan riwayat tersimpan terisolasi 6-lapis pada conversation_messages. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Owner mengirim pertanyaan bisnis, SOP internal, atau permintaan riset melalui teks, foto, voice note, atau pesan reply | ChatPacer mengelompokkan pesan masuk; InboundRecorder, OwnerResolver, dan MediaPreprocessor mengidentifikasi Owner (persona assistant) dengan isolasi 6-lapis (include: Identifikasi Pengirim, ChatPacer & Isolasi 6-Lapis). |
| | 2. | - | ContextBuilder memuat KB Publik + KB Internal (is_internal = true) serta ringkasan memori percakapan milik Owner. |
| | 3. | - | AI menjalankan penalaran (dan tool pencarian web real-time jika supports_web_search = true), membersihkan artefak Chain-of-Thought via AiCotCleaner, dan memformat balasan. |
| | 4. | Owner membaca jawaban atau analisis pada percakapan yang sama | Mengirim balasan terformat ke WhatsApp/Telegram dan mencatat biaya token pada token_usage_logs. |
| Alternative Workflow | Jika riwayat percakapan melebihi jendela pendek, sistem meringkas memori menggunakan preset aktif di luar transaksi DB (zero idle-in-transaction). Aksi penjadwalan, pembukuan keuangan SAK EMKM, dan pembuatan kwitansi/surat bisnis dijelaskan pada modulnya masing-masing (Modul 4, 5, dan 6). | | |
| Exceptional Workflow | Jika AI Provider gagal merespons atau kuota harian/saldo habis, sistem menjalankan fallback deterministik ramah. Jika akun Owner sedang ditangguhkan Admin, pesan inbound diblokir (account_suspended). | | |

#### 3.3.4 Modul Manajemen Penjadwalan, Google Calendar & Booking Pelanggan

**UCD-JDW-01: Menghubungkan Google Calendar (OAuth)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Menghubungkan Google Calendar (OAuth) | | |
| Process Owner | Owner Bisnis | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memberikan otorisasi aman kepada Meseid untuk mengakses Google Calendar milik Owner secara inkremental guna sinkronisasi jadwal dua arah dan pengecekan slot kosong. | | |
| Overview | Owner membuka tab Jadwal dan menekan "Hubungkan Google Calendar". Sistem menjalankan alur Google OAuth 2.0 inkremental (Never Downgrade Scopes agar tidak mencabut izin Google lain), menukar kode otorisasi menjadi token akses/refresh, mengenkripsinya, dan menyimpannya pada tabel google_connections. | | |
| Cross Requirement | FR-09.1 | | |
| Actor | Owner Bisnis (aktor utama); Google Calendar (aktor pendukung) | | |
| Preconditions | Owner sudah login ke website kontrol dan memiliki akun Google aktif. | | |
| Postconditions | Token OAuth Google Calendar tersimpan terenkripsi di google_connections dan status integrasi Google Calendar pada tab Jadwal berubah menjadi Terhubung. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Owner membuka tab Jadwal dan menekan "Hubungkan Google Calendar" | Membangun URL otorisasi Google OAuth 2.0 dengan scope Calendar dan parameter state anti-CSRF lalu mengarahkan peramban Owner. |
| | 2. | Owner memilih akun Google dan menyetujui izin akses Google Calendar | Memvalidasi state, menukar authorization code menjadi access/refresh token, dan mengenkripsi kredensial token. |
| | 3. | - | Menyimpan token terenkripsi pada tabel google_connections tanpa menurunkan scope lain yang sudah ada (Never Downgrade Scopes). |
| | 4. | Owner kembali ke tab Jadwal dan melihat status Google Calendar "Terhubung" | - |
| Alternative Workflow | Owner dapat menghubungkan ulang (re-authorize) kapan saja apabila token dicabut dari pengaturan keamanan akun Google. | | |
| Exceptional Workflow | Jika Owner menolak izin pada layar persetujuan Google atau layanan Google OAuth tidak dapat diakses, sistem membatalkan otorisasi secara aman dan menampilkan pesan agar mencoba ulang. | | |

**UCD-JDW-02: Membaca & Menyinkronkan Jadwal 2-Arah**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Membaca & Menyinkronkan Jadwal 2-Arah | | |
| Process Owner | Owner Bisnis | | |
| Date Created | 30 November 2026 | | |
| Purpose | Menampilkan daftar agenda bisnis terkini di Dashboard maupun chat serta memastikan konsistensi dua arah antara tabel schedules PostgreSQL dan Google Calendar Owner. | | |
| Overview | Owner melihat agenda mendatang di tab Jadwal atau menanyakan jadwalnya lewat chat Asisten, serta dapat menekan tombol sinkronisasi manual. Sistem mengambil jadwal dari PostgreSQL dan menyinkronkannya dengan Google Calendar (termasuk merekonsiliasi event yang diubah atau dihapus langsung dari aplikasi Google Calendar). | | |
| Cross Requirement | FR-09.1, FR-09.4 | | |
| Actor | Owner Bisnis (aktor utama); Google Calendar (aktor pendukung) | | |
| Preconditions | Owner sudah login (atau mengirim dari nomor WA/Telegram tertaut) dan Google Calendar telah terhubung. | | |
| Postconditions | Daftar agenda terbaru tampil akurat sesuai zona waktu IANA Owner dan perbedaan event akibat perubahan/penghapusan di Google Calendar telah direkonsiliasi. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Owner membuka tab Jadwal, menekan "Sinkronkan Sekarang", atau menanyakan jadwalnya via chat Asisten | Mengambil daftar jadwal milik tenant dari tabel schedules dan menarik delta event terbaru dari Google Calendar API. |
| | 2. | - | Merekonsiliasi perubahan jam, judul, maupun event yang dihapus langsung dari sisi Google Calendar agar tabel schedules & reminders tetap sinkron. |
| | 3. | Owner membaca daftar jadwal terkini (termasuk event All-Day) sesuai zona waktu IANA | Menampilkan daftar jadwal pada kalender web atau membalas ringkasan jadwal melalui chat. |
| Alternative Workflow | Jika belum ada jadwal pada rentang tanggal yang diminta, sistem menyampaikan bahwa agenda kosong. | | |
| Exceptional Workflow | Jika token Google Calendar kedaluwarsa/dicabut, sistem menampilkan data lokal terakhir disertai peringatan bahwa sinkronisasi Google gagal dan perlu dihubungkan ulang. | | |

**UCD-JDW-03: Membuat Jadwal (Tunggal & Batch via Web/Chat)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Membuat Jadwal (Tunggal & Batch via Web/Chat) | | |
| Process Owner | Owner Bisnis / Anggota Grup (Assistant) | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memungkinkan Owner maupun Anggota Grup berperan assistant membuat 1 jadwal atau beberapa jadwal sekaligus (batch) melalui form Web atau bahasa alami (12 bahasa & dialek daerah) secara aman tanpa bentrok. | | |
| Overview | Owner mengisi form jadwal di tab Jadwal, atau Owner / Anggota Grup berperan assistant (Kebijakan Opsi B) mengirim pesan permintaan jadwal tunggal/majemuk lewat chat. Sistem mengekstrak detail jadwal, memeriksa bentrok FreeBusy (include: Memeriksa Bentrok Jadwal (FreeBusy)), meminta konfirmasi pada jalur chat (include: Konfirmasi Aksi Jadwal (Fast-Path)), lalu menyimpan secara atomik ke schedules, reminders, dan Google Calendar. | | |
| Cross Requirement | FR-09.1, FR-09.2, FR-09.3, FR-09.6 | | |
| Actor | Owner Bisnis & Anggota Grup (Assistant) (aktor utama); Google Calendar & AI Provider (aktor pendukung) | | |
| Preconditions | Owner sudah login (atau mengirim dari nomor WA/Telegram tertaut / grup assistant) dan Google Calendar telah terhubung. | | |
| Postconditions | Satu atau seluruh jadwal dalam batch tersimpan di schedules & reminders, tersinkronisasi ke Google Calendar sesuai zona waktu IANA, dan pengaju menerima ringkasan berhasil. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Owner mengisi form di tab Jadwal, atau Owner / Anggota Grup (Assistant) mengirim perintah jadwal tunggal/batch lewat chat (mis. "Besok jam 10 meeting supplier dan jam 14 kirim barang") | Mengekstrak judul, tanggal, rentang waktu/All-Day, dan pengingat sesuai zona waktu IANA Owner (mendukung 12 bahasa & dialek daerah). |
| | 2. | - | Memeriksa ketersediaan slot terhadap jadwal lokal dan Google Calendar (include: Memeriksa Bentrok Jadwal (FreeBusy)). |
| | 3. | - | Pada jalur chat, menyimpan draf pada pending_actions (terisolasi per chat/grup) dan meminta konfirmasi ringkas (include: Konfirmasi Aksi Jadwal (Fast-Path)). |
| | 4. | Pengaju mengonfirmasi draf jadwal ("ya"/setuju) | Mengeksekusi fast-path fn_confirm_pending_action tanpa looping konfirmasi, menyimpan seluruh item ke schedules & reminders, membuat event di Google Calendar, dan mengirim konfirmasi selesai. |
| Alternative Workflow | Jika ditemukan bentrok waktu, sistem menampilkan jadwal yang bertabrakan beserta rekomendasi slot kosong terdekat sebelum konfirmasi. | | |
| Exceptional Workflow | Jika permintaan datang dari grup berperan admin, sistem memblokir akses kalender (Kebijakan Opsi B). Jika konfirmasi ditolak atau kedaluwarsa, draf dibatalkan bersih tanpa membuat event. | | |

**UCD-JDW-04: Mengedit & Menghapus Jadwal**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Mengedit & Menghapus Jadwal | | |
| Process Owner | Owner Bisnis | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memungkinkan Owner mengubah waktu, judul, atau pengingat suatu agenda maupun membatalkan/menghapus agenda secara konsisten di database lokal dan Google Calendar. | | |
| Overview | Owner memilih jadwal pada tab Jadwal atau mengirim perintah ubah/hapus jadwal melalui chat Asisten. Untuk perubahan waktu, sistem memeriksa potensi bentrok (include: Memeriksa Bentrok Jadwal (FreeBusy)), lalu menjalankan konfirmasi fast-path (include: Konfirmasi Aksi Jadwal (Fast-Path)) sebelum memperbarui/menghapus jadwal di schedules, reminders, dan Google Calendar. | | |
| Cross Requirement | FR-09.4 | | |
| Actor | Owner Bisnis (aktor utama); Google Calendar & AI Provider (aktor pendukung) | | |
| Preconditions | Owner sudah login (atau mengirim dari nomor WA/Telegram tertaut) dan jadwal target sudah terdaftar. | | |
| Postconditions | Jadwal dan entri pengingatnya diperbarui atau dihapus secara sinkron pada PostgreSQL dan Google Calendar Owner. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Owner memilih aksi Edit/Hapus pada tab Jadwal atau mengirim perintah ubah/batal jadwal lewat chat | Mengidentifikasi jadwal target milik tenant secara akurat berdasarkan ID atau konteks waktu/judul. |
| | 2. | - | Bila jam berubah, sistem menjalankan pengecekan bentrok (include: Memeriksa Bentrok Jadwal (FreeBusy)), dan pada jalur chat meminta konfirmasi (include: Konfirmasi Aksi Jadwal (Fast-Path)). |
| | 3. | Owner mengonfirmasi perubahan atau penghapusan | Memperbarui atau menghapus baris pada schedules & reminders serta memanggil Google Calendar API untuk menyinkronkan perubahan/penghapusan event. |
| | 4. | Owner melihat jadwal terbarui atau terhapus beserta konfirmasi berhasil | - |
| Alternative Workflow | Jika lebih dari satu jadwal memiliki judul serupa saat diminta lewat chat, AI meminta klarifikasi jadwal mana yang dimaksud sebelum menjalankan aksi. | | |
| Exceptional Workflow | Jika sinkronisasi ke Google Calendar gagal sementara, sistem mencatat error dan memberi tahu Owner agar melakukan sinkronisasi ulang tanpa menyatakan event sudah berubah di Google. | | |

**UCD-JDW-05: Mengatur Saklar & Merespons Booking Pelanggan**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Mengatur Saklar & Merespons Booking Pelanggan | | |
| Process Owner | Owner Bisnis | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memberikan kendali penuh kepada Owner untuk mengaktifkan/menonaktifkan fitur booking pelanggan serta menyetujui, menolak, atau mengusulkan waktu alternatif atas ajuan janji temu Pembeli. | | |
| Overview | Owner mengatur saklar Booking Pelanggan (ON/OFF) pada tab Jadwal. Ketika terdapat ajuan booking berstatus pending dari Pembeli, Owner menerima notifikasi dan dapat menyetujui (otomatis membuat event di schedules & Google Calendar serta mengirim konfirmasi ke Pembeli), menolak, atau mengusulkan waktu alternatif melalui Dashboard maupun chat. | | |
| Cross Requirement | FR-09.5 | | |
| Actor | Owner Bisnis (aktor utama); WhatsApp / Telegram & Google Calendar (aktor pendukung) | | |
| Preconditions | Owner sudah login (atau menerima notifikasi pada chat tertaut) dan Google Calendar terhubung. | | |
| Postconditions | Status saklar booking tersimpan; bila merespons ajuan, status tabel bookings berubah (approved/rejected/rescheduled), event Google Calendar dibuat jika disetujui, dan Pembeli menerima pemberitahuan di chat. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Owner mengubah saklar Booking Pelanggan (ON/OFF) pada tab Jadwal | Menyimpan status saklar booking pada konfigurasi bisnis; bila OFF, Admin Toko otomatis menolak ajuan booking baru. |
| | 2. | Owner membuka daftar permintaan booking berstatus pending (atau menerima notifikasi chat) | Menampilkan detail pemohon, layanan, dan waktu yang diajukan Pembeli. |
| | 3. | Owner memilih "Setujui", "Tolak", atau "Usulkan Waktu Alternatif" | Bila disetujui, sistem memeriksa ulang ketersediaan slot, membuat event di schedules & Google Calendar, lalu memperbarui status bookings. |
| | 4. | - | Mengirim pesan keputusan (konfirmasi disetujui, penolakan sopan, atau tawaran waktu alternatif) ke chat Pembeli melalui WhatsApp/Telegram. |
| Alternative Workflow | Owner dapat menambahkan catatan singkat saat menolak atau mengusulkan jadwal alternatif agar komunikasi tetap personal. | | |
| Exceptional Workflow | Jika slot ternyata sudah terisi oleh agenda lain saat Owner menekan Setujui, sistem mendeteksi bentrok, menahan pembuatan event, dan menyarankan Owner memilih waktu alternatif. | | |

**UCD-JDW-06: Mengajukan Booking Janji Temu (2-Langkah)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Mengajukan Booking Janji Temu (2-Langkah) | | |
| Process Owner | Pembeli | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memungkinkan Pembeli mengajukan janji temu secara mandiri sesuai jam operasional dan slot kosong Google Calendar tanpa membocorkan detail agenda pribadi Owner. | | |
| Overview | Saat saklar Booking Pelanggan ON, Pembeli meminta janji temu melalui chat WhatsApp/Telegram. Bot Admin memeriksa jam operasional dan slot kosong (include: Memeriksa Bentrok Jadwal (FreeBusy)) tanpa menampilkan isi agenda Owner, memandu alur 2-langkah (ajukan lalu konfirmasi), menyimpan permintaan ke tabel bookings berstatus pending, dan mengirim notifikasi persetujuan ke Owner. | | |
| Cross Requirement | FR-08.4, FR-09.5 | | |
| Actor | Pembeli (aktor utama); AI Provider, Google Calendar & WhatsApp / Telegram (aktor pendukung) | | |
| Preconditions | Bot aktif, saklar Booking Pelanggan berstatus ON, jam operasional telah diatur, dan Google Calendar terhubung. | | |
| Postconditions | Permintaan janji temu tersimpan pada tabel bookings berstatus pending dan notifikasi persetujuan terkirim ke Owner. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Pembeli mengirim permintaan janji temu beserta waktu dan layanan yang diinginkan melalui chat | Bot Admin memverifikasi saklar booking ON, mengecek jam operasional, serta memeriksa slot kosong di Google Calendar tanpa membocorkan detail agenda Owner (include: Memeriksa Bentrok Jadwal (FreeBusy)). |
| | 2. | - | Menawarkan ringkasan slot kosong dan meminta konfirmasi ajuan dari Pembeli (langkah 1 dari 2). |
| | 3. | Pembeli mengonfirmasi ajuan booking (langkah 2 dari 2) | Menyimpan data permintaan ke tabel bookings berstatus pending dan mengirim notifikasi ke Owner. |
| | 4. | Pembeli menerima balasan bahwa ajuan telah diteruskan dan menunggu persetujuan Owner | - |
| Alternative Workflow | Jika saklar Booking Pelanggan berstatus OFF, sistem menolak permintaan booking secara sopan dan guardFakeCustomerBookingReply mencegat segala klaim booking palsu. | | |
| Exceptional Workflow | Jika waktu yang diminta berada di luar jam operasional atau berbenturan dengan jadwal sibuk Owner, bot menolaknya secara sopan dan menawarkan slot kosong terdekat. | | |

**UCD-JDW-07: Mengirim Pengingat Jadwal Otomatis**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Mengirim Pengingat Jadwal Otomatis | | |
| Process Owner | System Scheduler (Pemicu) / Owner Bisnis (Penerima) | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memastikan Owner atau grup internal tidak melewatkan agenda penting melalui pengingat chat otomatis tepat waktu dan bebas duplikasi. | | |
| Overview | Worker latar belakang (System Scheduler) memindai tabel reminders yang waktunya telah jatuh tempo dengan mekanisme anti-race-guard, menyusun pesan pengingat dengan sapaan yang sesuai (DM vs Grup), lalu mengirimkannya melalui WhatsApp/Telegram tepat satu kali. | | |
| Cross Requirement | FR-09.4, FR-09.7 | | |
| Actor | System Scheduler (pemicu sistem); WhatsApp / Telegram (aktor pendukung); Owner Bisnis / Anggota Grup (penerima) | | |
| Preconditions | Jadwal dan entri reminders berstatus aktif telah terdaftar dan kanal WhatsApp/Telegram berstatus connected. | | |
| Postconditions | Pesan pengingat terkirim tepat satu kali ke target DM atau JID grup @g.us yang valid dan status reminder diperbarui menjadi sent. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | System Scheduler memindai entri reminders yang jatuh tempo secara periodik | Mengunci baris reminder menggunakan anti-race-guard agar tidak diproses ganda oleh worker konkuren. |
| | 2. | - | Menyusun pesan pengingat berisi judul, waktu, dan detail agenda dengan sapaan target (DM vs Grup). |
| | 3. | - | Mengirim pesan melalui Bot Gateway ke target DM atau JID grup @g.us yang valid dan menandai status sent. |
| | 4. | Owner / penerima membaca pengingat di chat | - |
| Alternative Workflow | Jika jadwal diubah atau dihapus sebelum waktu pengingat tiba, entri reminder diperbarui atau dibatalkan secara otomatis. | | |
| Exceptional Workflow | Jika pengiriman gagal karena kanal terputus sementara, kegagalan dicatat pada system_logs dan dicoba ulang sesuai batas retry tanpa menghasilkan pengiriman ganda. | | |

#### 3.3.5 Modul Pembukuan Akuntansi & Laporan Keuangan (SAK EMKM) [Pro]

**UCD-KEU-01: Menghubungkan & Inisialisasi Workspace Sheets (01-05) (Pro)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Menghubungkan & Inisialisasi Workspace Sheets (01-05) (Pro) | | |
| Process Owner | Owner Pro | | |
| Date Created | 30 November 2026 | | |
| Purpose | Menghubungkan Google Drive & Sheets secara inkremental serta membangun struktur folder bisnis dan lima buku kerja Google Sheets standar SAK EMKM secara otomatis, termasuk pemulihan bila file rusak atau terhapus. | | |
| Overview | Owner Pro mengotorisasi Google Drive & Sheets secara inkremental (tanpa mencabut scope Google Calendar / Never Downgrade Scopes) lalu menginisialisasi Workspace dari tab Keuangan. Sistem membuat folder Meseid beserta Blueprint Spreadsheet 01–05 dan menyimpan ikatannya pada finance_sheet_bindings. Jika file terdeteksi berada di Trash atau rusak, Owner dapat menjalankan Self-Healing Resync berproteksi Redis lock (extend: Memulihkan Workspace Sheets (Self-Healing Resync)). | | |
| Cross Requirement | FR-10.1, FR-11.1, FR-11.5 | | |
| Actor | Owner Pro (aktor utama); Google Drive & Sheets (aktor pendukung) | | |
| Preconditions | Owner berstatus paket Pro aktif. | | |
| Postconditions | Token OAuth Drive/Sheets terenkripsi tersimpan, folder bisnis dan Blueprint Sheets 01–05 terikat pada finance_sheet_bindings, dan seluruh buku kerja sinkron dengan buku besar PostgreSQL. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Owner Pro membuka tab Keuangan, menghubungkan OAuth Google Drive & Sheets (jika belum), lalu menekan "Inisialisasi Workspace" | Memverifikasi status Pro dan cakupan OAuth Drive & Sheets (Never Downgrade Scopes). |
| | 2. | - | Membuat struktur folder Meseid dan Blueprint Spreadsheet 01–05 di Google Drive serta menyimpan referensi pada finance_sheet_bindings. |
| | 3. | (Kondisional) Menekan "Resync Workspace" apabila file terdeteksi rusak atau di Trash | Mengambil Redis distributed lock, memulihkan/membuat ulang spreadsheet, dan menyinkronkan ulang seluruh baris dari PostgreSQL secara bersih (extend: Memulihkan Workspace Sheets (Self-Healing Resync)). |
| | 4. | Melihat status Workspace "Tersinkronisasi" dan tautan langsung ke Drive/Sheets | - |
| Alternative Workflow | Jika Owner berstatus paket Free membuka tab Keuangan, sistem menampilkan ProFeatureLockScreen beserta tombol upgrade dan menolak panggilan API keuangan dengan HTTP 403. | | |
| Exceptional Workflow | Jika token Google dicabut atau kuota API Google terlampaui, sistem melepaskan Redis lock, mencatat error, dan menjaga data PostgreSQL tetap utuh tanpa korup. | | |

**UCD-KEU-02: Mencatat Transaksi Keuangan Double-Entry (Web/Chat) (Pro)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Mencatat Transaksi Keuangan Double-Entry (Web/Chat) (Pro) | | |
| Process Owner | Owner Pro | | |
| Date Created | 30 November 2026 | | |
| Purpose | Mencatat setiap pemasukan, pengeluaran, utang, piutang, dan aset tetap secara akurat sesuai standar double-entry SAK EMKM dari Dashboard maupun chat/foto nota. | | |
| Overview | Owner Pro menginput transaksi melalui form tab Keuangan atau mengirim pesan teks, Voice Note, maupun foto struk/nota di chat Asisten (extend: Mengekstrak Bukti Nota via OCR & 7 Tool MCP). Sistem memvalidasi keseimbangan debit = kredit secara deterministik, memposting ke jurnal_umum, jurnal_baris, dan buku pembantu/fixed_assets/transaction_evidences, lalu menjalankan debounce ripple sync ke Google Sheets. | | |
| Cross Requirement | FR-11.2, FR-11.3 | | |
| Actor | Owner Pro (aktor utama); AI Provider, Google Drive & Sheets & WhatsApp / Telegram (aktor pendukung) | | |
| Preconditions | Owner berstatus paket Pro aktif. Untuk jalur chat, pesan dikirim dari nomor WA/Telegram tertaut milik Owner. | | |
| Postconditions | Jurnal seimbang tersimpan atomik di PostgreSQL, bukti transaksi terlampir bila ada, dan baris terkait pada Google Sheets Blueprint 01–05 tersinkronisasi bersih. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Owner Pro mengisi form transaksi di tab Keuangan atau mengirim teks/Voice Note/foto struk belanja via chat Asisten | Jika lewat chat/foto, AI mengekstrak nominal, tanggal, akun, dan pihak melalui OCR & 7 AI MCP Tools dengan disambiguasi 12 bahasa lalu meminta konfirmasi (extend: Mengekstrak Bukti Nota via OCR & 7 Tool MCP). |
| | 2. | Owner Pro mengonfirmasi transaksi | Backend menjalankan validasi deterministik debit = kredit dan memposting ke jurnal_umum, jurnal_baris, serta buku_pembantu/fixed_assets/transaction_evidences. |
| | 3. | - | Memicu debounce ripple sync berproteksi Redis lock untuk memperbarui baris Google Sheets terkait tanpa merusak rumus. |
| | 4. | Owner Pro menerima ringkasan jurnal berhasil tercatat | - |
| Alternative Workflow | Jika foto struk buram atau akun debit/kredit ambigu, AI meminta klarifikasi singkat sebelum memposting jurnal. | | |
| Exceptional Workflow | Jika Pembeli (mode admin) mengirim kalimat pembukuan atau foto nota, sistem menolak pencatatan dan membuang payload keuangan. Jika total debit tidak sama dengan kredit, transaksi ditolak atomik oleh PostgreSQL. | | |

**UCD-KEU-03: Mengubah & Membatalkan Transaksi (Jurnal Pembalik) (Pro)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Mengubah & Membatalkan Transaksi (Jurnal Pembalik) (Pro) | | |
| Process Owner | Owner Pro | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memungkinkan Owner Pro mengoreksi atau membatalkan transaksi yang sudah tercatat tanpa merusak jejak audit akuntansi maupun rumus pada Google Sheets. | | |
| Overview | Owner Pro memilih aksi Edit atau Batalkan pada transaksi yang sudah tercatat di tab Keuangan. Sistem menjaga integritas audit dengan membuat jurnal pembalik melalui fungsi PostgreSQL fn_reverse_journal (serta jurnal pengganti bila diubah), menampilkan label bisnis yang ramah di UI, dan memperbarui Google Sheets secara aman tanpa merusak rumus (anti-#REF!). | | |
| Cross Requirement | FR-11.4 | | |
| Actor | Owner Pro (aktor utama); Google Drive & Sheets (aktor pendukung) | | |
| Preconditions | Owner berstatus paket Pro aktif dan transaksi target sudah tercatat di buku besar tenant. | | |
| Postconditions | Jurnal pembalik (dan jurnal koreksi bila edit) tercatat atomik di PostgreSQL; tampilan UI menampilkan status ramah dan baris Google Sheets tersinkronisasi tanpa error rumus (#REF!). | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Owner Pro membuka daftar transaksi pada tab Keuangan dan memilih "Edit" atau "Batalkan" | Menampilkan detail transaksi beserta konfirmasi perubahan/pembatalan. |
| | 2. | Owner Pro mengonfirmasi koreksi nominal/akun atau pembatalan transaksi | Mengeksekusi fn_reverse_journal secara atomik di PostgreSQL (dan memposting jurnal baru yang seimbang bila operasi berupa Edit). |
| | 3. | - | Memicu sinkronisasi berproteksi Redis lock untuk memperbarui baris terkait pada Google Sheets tanpa mematahkan formula (anti-#REF!). |
| | 4. | Owner Pro melihat daftar transaksi terbarui dengan label bisnis ramah | - |
| Alternative Workflow | Riwayat jurnal asli dan jurnal pembaliknya tetap tersimpan rapi di buku besar untuk kepentingan audit. | | |
| Exceptional Workflow | Jika transaksi sudah pernah dibatalkan sebelumnya, sistem menolak pembalikan ganda untuk mencegah saldo minus atau ketimpangan neraca. | | |

**UCD-KEU-04: Melihat & Menganalisis Laporan Keuangan & Pajak (Pro)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Melihat & Menganalisis Laporan Keuangan & Pajak (Pro) | | |
| Process Owner | Owner Pro | | |
| Date Created | 30 November 2026 | | |
| Purpose | Menyajikan kondisi keuangan bisnis (Laba Rugi, Neraca, Arus Kas, rasio DER, dan Ringkasan Pajak) berbasis perhitungan deterministik PostgreSQL serta analisis naratif selektif melalui AI. | | |
| Overview | Owner Pro memilih periode dan jenis laporan pada tab Keuangan atau menanyakan bagian laporan tertentu secara selektif lewat chat Asisten. Seluruh angka laporan dihitung secara deterministik langsung dari Buku Besar dan Neraca Saldo di PostgreSQL (bukan dihitung LLM); jika diminta analisis, AI menyusun narasi tren beserta penegasan disclaimer alat bantu. | | |
| Cross Requirement | FR-11.6 | | |
| Actor | Owner Pro (aktor utama); AI Provider (aktor pendukung untuk narasi analisis) | | |
| Preconditions | Owner berstatus paket Pro aktif. | | |
| Postconditions | Angka laporan keuangan dan ringkasan pajak tampil konsisten 100% dengan Buku Besar, beserta narasi analisis dan disclaimer alat bantu bila diminta. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Owner Pro memilih rentang periode dan jenis laporan (Laba Rugi, Neraca, Arus Kas, DER, atau Ringkasan Pajak) di tab Keuangan atau via chat | Menghitung seluruh angka laporan secara deterministik langsung dari view akuntansi PostgreSQL (Buku Besar & Neraca Saldo). |
| | 2. | (Opsional) Owner Pro meminta analisis performa keuangan | AI Provider menyusun narasi tren pendapatan, beban, arus kas, dan rasio DER berdasarkan angka terhitung tersebut dengan mencantumkan disclaimer bahwa hasil adalah alat bantu, bukan pengganti akuntan/konsultan pajak resmi. |
| | 3. | Owner Pro membaca laporan keuangan dan narasi analisis | - |
| Alternative Workflow | Melalui chat Asisten, Owner Pro dapat meminta bagian laporan tertentu secara selektif (mis. hanya Laba Rugi bulan berjalan). | | |
| Exceptional Workflow | Jika periode yang dipilih belum memiliki transaksi tercatat, sistem menampilkan laporan bernilai nol disertai penjelasan tanpa mengarang angka. | | |

**UCD-KEU-05: Mengekspor Laporan Keuangan (PDF 4 Skala & Excel 15 Tab) (Pro)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Mengekspor Laporan Keuangan (PDF 4 Skala & Excel 15 Tab) (Pro) | | |
| Process Owner | Owner Pro | | |
| Date Created | 30 November 2026 | | |
| Purpose | Menghasilkan dokumen laporan keuangan resmi siap cetak/bagikan dalam format PDF (4 skala usaha) dan Excel (15 tab) yang konsisten dengan Buku Besar dan tersimpan pada arsip berversi. | | |
| Overview | Owner Pro menekan tombol ekspor PDF (memilih 1 dari 4 skala usaha) atau ekspor Excel (15 tab akuntansi lengkap) pada tab Keuangan. Backend merender berkas secara deterministik dari PostgreSQL, menyimpannya ke penyimpanan arsip berversi agar juga dapat diakses ulang melalui Modul 6 (Pusat Arsip Berversi), dan menyediakan tautan unduh langsung. | | |
| Cross Requirement | FR-11.6 | | |
| Actor | Owner Pro (aktor utama); Google Drive (aktor pendukung) | | |
| Preconditions | Owner berstatus paket Pro aktif dan berada pada tab Keuangan. | | |
| Postconditions | Berkas laporan keuangan PDF (4 skala) atau Excel (15 tab) berhasil dirender, tercatat sebagai versi arsip baru (v1, v2, ...), dan terunduh ke perangkat Owner. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Owner Pro memilih periode laporan serta menekan "Ekspor PDF (4 Skala)" atau "Ekspor Excel (15 Tab)" | Mengambil data Buku Besar, Neraca Saldo, dan buku pembantu secara deterministik dari PostgreSQL. |
| | 2. | - | Merender berkas PDF sesuai skala usaha terpilih atau workbook Excel 15 tab lengkap beserta disclaimer alat bantu. |
| | 3. | - | Menyimpan hasil ekspor ke penyimpanan arsip berversi (documents & document_versions) dan menyinkronkan berkas ke Google Drive bila terhubung. |
| | 4. | Owner Pro mengunduh berkas laporan PDF/Excel | - |
| Alternative Workflow | Owner Pro dapat mengunduh ulang hasil ekspor laporan keuangan periode sebelumnya kapan saja melalui Pusat Arsip pada Modul 6. | | |
| Exceptional Workflow | Jika terjadi kegagalan unggah ke Google Drive, berkas tetap tersimpan pada arsip lokal sistem sehingga Owner tetap dapat mengunduhnya. | | |

#### 3.3.6 Modul Pembuatan Dokumen Bisnis, Kwitansi & Arsip Berversi (AI-First) [Pro]

**UCD-DOK-01: Membuat Kwitansi & Surat Bisnis dari Template (AI/Web) (Pro)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Membuat Kwitansi & Surat Bisnis dari Template (AI/Web) (Pro) | | |
| Process Owner | Owner Pro | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memungkinkan Owner Pro menerbitkan dokumen administratif bisnis terstruktur — seperti kwitansi pembayaran, invoice/faktur, surat penawaran, dan nota — secara cepat via chat Asisten maupun form template Dashboard. | | |
| Overview | Owner Pro meminta pembuatan kwitansi atau surat bisnis melalui chat Asisten (tool doc_create_from_template) atau memilih template pada tab Dokumen. Sistem memvalidasi field dokumen, merender berkas PDF/DOCX dan menyimpan snapshot versi awal v1 (include: Merender Berkas PDF/DOCX & Snapshot Versi), serta mengirimkan lampiran berkas langsung ke chat Owner apabila diminta lewat chat (extend: Mengirim Lampiran Dokumen ke Chat Owner). | | |
| Cross Requirement | FR-10.1, FR-12.1, FR-12.3 | | |
| Actor | Owner Pro (aktor utama); AI Provider, Google Drive & WhatsApp / Telegram (aktor pendukung) | | |
| Preconditions | Owner berstatus paket Pro aktif. | | |
| Postconditions | Entri dokumen baru tersimpan pada tabel documents dan versi v1 pada document_versions (trigger_set_document_version_no); berkas PDF/DOCX siap diunduh dan terkirim ke chat bila diminta lewat chat. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Owner Pro meminta pembuatan kwitansi/invoice/surat penawaran/nota lewat chat Asisten atau mengisi form template di tab Dokumen | Jika lewat chat, AI mengekstrak jenis template dan seluruh field (nama penerima, nominal, item, tanggal) melalui tool doc_create_from_template. |
| | 2. | - | Backend memvalidasi kelengkapan field, merender berkas PDF/DOCX, dan menyimpan snapshot v1 pada documents & document_versions (include: Merender Berkas PDF/DOCX & Snapshot Versi). |
| | 3. | - | (Bila diminta lewat chat) Bot Gateway mengirimkan berkas lampiran PDF/DOCX langsung ke percakapan Owner (extend: Mengirim Lampiran Dokumen ke Chat Owner). |
| | 4. | Owner Pro menerima lampiran dokumen di chat atau melihatnya di tab Dokumen Web | - |
| Alternative Workflow | Jika Owner berstatus paket Free membuka tab Dokumen, sistem menampilkan ProFeatureLockScreen dan menolak API dokumen dengan HTTP 403. | | |
| Exceptional Workflow | Jika Pembeli (mode admin) mencoba membuat dokumen bisnis Owner melalui chat maupun API, sistem menolak permintaan secara tegas dengan isolasi penuh per owner_id. | | |

**UCD-DOK-02: Menyunting Field Isi Dokumen Bisnis (Pro)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Menyunting Field Isi Dokumen Bisnis (Pro) | | |
| Process Owner | Owner Pro | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memungkinkan Owner Pro merevisi isi kwitansi, invoice, surat penawaran, atau nota yang telah terbit tanpa pernah menimpa atau menghilangkan riwayat versi sebelumnya. | | |
| Overview | Owner Pro membuka detail dokumen pada tab Dokumen untuk menyunting field isian (PATCH /:id/fields). Sistem mengambil Redis distributed lock untuk mencegah konflik edit simultan, memvalidasi field baru, lalu merender ulang berkas PDF/DOCX dan membuat snapshot versi berikutnya secara otomatis (include: Merender Berkas PDF/DOCX & Snapshot Versi). | | |
| Cross Requirement | FR-12.2, FR-12.3 | | |
| Actor | Owner Pro (aktor utama); Google Drive (aktor pendukung) | | |
| Preconditions | Owner berstatus paket Pro aktif dan dokumen target telah memiliki minimal versi v1 milik tenant tersebut. | | |
| Postconditions | Versi baru (v+1) terbuat secara atomik pada document_versions sementara versi sebelumnya (v1..v) tetap utuh dan dapat diunduh. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Owner Pro membuka detail dokumen di tab Dokumen lalu mengubah nilai field isi (nominal, tanggal, keterangan, penerima) | Memverifikasi kepemilikan RLS owner_id dan mengambil Redis distributed lock pada ID dokumen target. |
| | 2. | Owner Pro menekan tombol "Simpan Perubahan" | Memvalidasi payload field baru, merender ulang berkas PDF/DOCX, dan menyimpan snapshot versi berikutnya v+1 (include: Merender Berkas PDF/DOCX & Snapshot Versi). |
| | 3. | - | Melepaskan Redis lock dan memperbarui tampilan pratinjau serta daftar riwayat versi dokumen. |
| | 4. | Owner Pro melihat versi terbaru aktif beserta riwayat versi terdahulu | - |
| Alternative Workflow | Owner dapat mengunduh versi sebelum disunting maupun versi sesudah disunting kapan saja. | | |
| Exceptional Workflow | Jika terjadi dua permintaan edit bersamaan pada dokumen yang sama, Redis lock mencegah race condition dan mengembalikan status konflik agar dicoba ulang bersih. | | |

**UCD-DOK-03: Mengembalikan Versi Dokumen Sebelumnya (Revert) (Pro)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Mengembalikan Versi Dokumen Sebelumnya (Revert) (Pro) | | |
| Process Owner | Owner Pro | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memungkinkan Owner Pro memulihkan isi dokumen bisnis ke versi historis tertentu secara aman dengan tetap mencatat tindakan revert sebagai versi baru yang dapat diaudit. | | |
| Overview | Owner Pro membuka tab riwayat versi pada detail dokumen dan memilih tombol "Revert" pada versi historis (POST /:id/revert). Sistem mengambil Redis lock, memuat payload versi target, lalu merender ulang berkas dan menyimpannya sebagai snapshot versi terbaru (v+1) tanpa menghapus versi di antaranya (include: Merender Berkas PDF/DOCX & Snapshot Versi). | | |
| Cross Requirement | FR-12.2, FR-12.3 | | |
| Actor | Owner Pro (aktor utama); Google Drive (aktor pendukung) | | |
| Preconditions | Owner berstatus paket Pro aktif dan dokumen target memiliki minimal 2 versi (v1, v2, ...). | | |
| Postconditions | Isi versi historis pilihan dipulihkan sebagai versi terbaru (v+1) secara atomik tanpa menghapus versi sebelumnya. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Owner Pro membuka riwayat versi sebuah dokumen dan memilih versi lama yang ingin dipulihkan | Menampilkan ringkasan metadata versi target dan dialog konfirmasi revert. |
| | 2. | Owner Pro menekan "Konfirmasi Revert" | Memverifikasi kepemilikan RLS owner_id, mengambil Redis distributed lock, dan memuat snapshot payload versi target. |
| | 3. | - | Merender berkas PDF/DOCX dari payload versi target dan menyimpannya sebagai snapshot versi baru v+1 (include: Merender Berkas PDF/DOCX & Snapshot Versi). |
| | 4. | Owner Pro melihat versi hasil revert menjadi versi aktif terbaru | Melepaskan Redis lock dan memperbarui daftar versi pada antarmuka. |
| Alternative Workflow | Jika Owner membatalkan dialog konfirmasi revert, tidak ada versi baru yang dibuat. | | |
| Exceptional Workflow | Jika nomor versi target tidak ditemukan atau milik tenant lain, sistem menolak permintaan dengan HTTP 404/403. | | |

**UCD-DOK-04: Mencari & Mengunduh Riwayat Arsip Dokumen Berversi (Pro)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Mencari & Mengunduh Riwayat Arsip Dokumen Berversi (Pro) | | |
| Process Owner | Owner Pro | | |
| Date Created | 30 November 2026 | | |
| Purpose | Menyediakan pusat arsip dokumen terpusat dan terisolasi per tenant agar Owner Pro dapat menelusuri, menyaring, dan mengunduh versi terbaru maupun historis dari seluruh dokumen bisnis dan hasil ekspor laporan. | | |
| Overview | Owner Pro membuka Pusat Arsip pada tab Dokumen untuk mencari atau menyaring dokumen (kwitansi, invoice, surat penawaran, nota, maupun berkas ekspor laporan keuangan PDF/Excel dari Modul 5), meninjau riwayat versi (v1, v2, ...), serta mengunduh versi terbaru atau versi historis spesifik melalui GET /:id/download?version=<n>. | | |
| Cross Requirement | FR-11.6, FR-12.2, FR-12.3 | | |
| Actor | Owner Pro (aktor utama); Google Drive (aktor pendukung) | | |
| Preconditions | Owner berstatus paket Pro aktif dan telah memiliki minimal satu dokumen atau hasil ekspor tersimpan. | | |
| Postconditions | Berkas PDF/DOCX/Excel sesuai versi yang dipilih berhasil diunduh ke perangkat Owner dengan isolasi penuh antar-tenant. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Owner Pro membuka Pusat Arsip pada tab Dokumen dan memasukkan kata kunci/filter kategori dokumen | Menanyakan tabel documents dan document_versions di bawah isolasi RLS meseid_owner_ctx. |
| | 2. | Owner Pro memilih satu dokumen untuk melihat daftar riwayat versinya (v1, v2, ...) | Menampilkan metadata setiap versi (nomor versi, waktu pembuatan, jenis perubahan, ukuran/format berkas). |
| | 3. | Owner Pro menekan "Unduh" pada versi terbaru atau versi historis spesifik | Backend memvalidasi kepemilikan owner_id pada GET /:id/download?version=<n> dan mengalirkan berkas PDF/DOCX/Excel terkait. |
| | 4. | Berkas arsip tersimpan di perangkat Owner | - |
| Alternative Workflow | Jika parameter version tidak disertakan, sistem otomatis mengunduh versi terbaru dari dokumen tersebut. | | |
| Exceptional Workflow | Jika Pembeli atau tenant lain mencoba mengakses ID dokumen milik Owner melalui URL/API, PostgreSQL RLS dan pengecekan kepemilikan menolak dengan HTTP 403/404 tanpa membocorkan keberadaan berkas. | | |

#### 3.3.7 Modul Manajemen Langganan, Kredit USD & Ringkasan Beranda

**UCD-BIL-01: Melihat Ringkasan KPI Beranda**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Melihat Ringkasan KPI Beranda | | |
| Process Owner | Owner Bisnis / Owner Pro | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memberikan visibilitas cepat dan akurat kepada Owner atas performa harian bisnis, status konektivitas kanal, jadwal mendatang, dan status langganan pada satu halaman utama. | | |
| Overview | Owner membuka tab Beranda pada Dashboard Web. Sistem mengagregasi statistik riil milik tenant secara langsung dari PostgreSQL di bawah isolasi RLS meseid_owner_ctx (tanpa data dummy/placeholder) serta menampilkan BotUnconfiguredBanner apabila belum ada kanal WhatsApp/Telegram yang terhubung. | | |
| Cross Requirement | FR-02.3, FR-02.5 | | |
| Actor | Owner Bisnis (Paket Free) — diwarisi oleh Owner Pro (aktor utama) | | |
| Preconditions | Owner sudah login ke website kontrol dan telah menyelesaikan onboarding. | | |
| Postconditions | Seluruh kartu KPI riil (status kanal, jumlah percakapan, agenda mendatang, pertanyaan tak terjawab, dan paket aktif) tampil akurat di layar Beranda. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Owner membuka tab Beranda pada Dashboard Owner | Mengeksekusi query agregasi riil tenant pada PostgreSQL di bawah isolasi RLS meseid_owner_ctx. |
| | 2. | - | Memeriksa status channel_connections untuk menentukan apakah BotUnconfiguredBanner perlu ditampilkan. |
| | 3. | Owner membaca ringkasan KPI harian dan menavigasi ke tab terkait bila diperlukan | Menyajikan kartu statistik real-time tanpa data dummy. |
| Alternative Workflow | Pada akun Owner yang baru selesai onboarding, kartu KPI menampilkan angka nol riil disertai panduan cepat menautkan bot. | | |
| Exceptional Workflow | Jika sesi login sudah kedaluwarsa saat memuat Beranda, sistem mengalihkan pengguna ke halaman login. | | |

**UCD-BIL-02: Memantau Paket, Kuota/Saldo USD & Riwayat Bayar**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Memantau Paket, Kuota/Saldo USD & Riwayat Bayar | | |
| Process Owner | Owner Bisnis / Owner Pro | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memberikan transparansi penuh atas status paket langganan aktif, sisa kuota harian Free atau saldo Kredit USD, riwayat pembayaran, serta tarif IDR terkini berbasis kurs FX publik. | | |
| Overview | Owner membuka tab Langganan untuk melihat status paket (Free, Pro Saldo, atau Pro Unlimited), sisa kuota harian Free (default $0.0100/hari) atau saldo credit_wallets, riwayat payment_history, serta daftar paket yang tarif IDR-nya dihitung otomatis dari kurs FX (include: Menghitung Tarif IDR dari Kurs FX). Apabila masa aktif Pro berakhir atau saldo Pro Saldo habis ($0), sistem menjalankan penurunan halus ke mode Free (extend: Menjalankan Graceful Fallback ke Mode Free). | | |
| Cross Requirement | FR-10.4, FR-10.5, FR-10.6 | | |
| Actor | Owner Bisnis (Paket Free) — diwarisi oleh Owner Pro (aktor utama); FX Oracle (aktor pendukung) | | |
| Preconditions | Owner sudah login ke website kontrol. | | |
| Postconditions | Status paket, sisa kuota/saldo Kredit USD, riwayat transaksi pembayaran, dan harga IDR paket mutakhir tampil akurat. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Owner membuka tab Langganan pada Dashboard Owner | Membaca status subscriptions, credit_wallets, free_quota_policies, dan riwayat payment_history milik tenant. |
| | 2. | - | Mengambil kurs efektif USD/IDR dari Redis/DB/FX Oracle, menerapkan buffer spread FX dan pembulatan ke atas ke kelipatan roundingStepIdr (include: Menghitung Tarif IDR dari Kurs FX). |
| | 3. | Owner meninjau sisa kuota/kredit, riwayat pembayaran, dan opsi paket yang tersedia | - |
| Alternative Workflow | Jika masa aktif Pro telah berakhir atau saldo Pro Saldo mencapai $0, sistem menjalankan graceful fallback ke mode Free (extend: Menjalankan Graceful Fallback ke Mode Free) dan mengunci kembali fitur Pro-Only. | | |
| Exceptional Workflow | Jika penyedia FX Oracle utama gagal atau melaporkan lonjakan ekstrem > 10% tanpa konfirmasi penyedia lain, sistem melakukan failover ke penyedia cadangan atau mempertahankan kurs valid terakhir di database. | | |

**UCD-BIL-03: Berlangganan Paket Pro (Saldo / Unlimited)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Berlangganan Paket Pro (Saldo / Unlimited) | | |
| Process Owner | Owner Bisnis (Paket Free) | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memungkinkan Owner meningkatkan paket dari Free ke Pro Saldo atau Pro Unlimited melalui Midtrans Snap agar seluruh fitur Pro-Only (Keuangan SAK EMKM, Dokumen Bisnis, dan Preset Model Pro) segera terbuka. | | |
| Overview | Owner memilih paket Pro Saldo atau Pro Unlimited pada tab Langganan dan menyelesaikan pembayaran melalui Midtrans Snap. Sistem menerima notifikasi HTTP webhook Midtrans, memverifikasi tanda tangan SHA-512 dan mengaktifkan paket secara atomik via fn_activate_subscription (include: Verifikasi Webhook SHA-512 & Aktivasi Paket), sehingga akses fitur Pro-Only langsung terbuka. | | |
| Cross Requirement | FR-10.1, FR-10.2, FR-10.3, FR-10.6 | | |
| Actor | Owner Bisnis (Paket Free) (aktor utama); Midtrans (aktor pendukung) | | |
| Preconditions | Owner sudah login dan layanan Midtrans Snap dapat diakses. | | |
| Postconditions | Status settlement tercatat di payment_history, paket Pro aktif beserta alokasi Kredit USD awal (untuk Pro Saldo), dan seluruh fitur Pro-Only terbuka seketika. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Owner memilih paket Pro Saldo atau Pro Unlimited pada tab Langganan lalu klik "Bayar" | Mengunci nominal IDR berbasis kurs FX aktif, mencatat order pending di payment_history, dan membuat token transaksi Midtrans Snap. |
| | 2. | Owner menyelesaikan pembayaran pada antarmuka Midtrans Snap | Midtrans mengirim HTTP webhook status settlement/capture ke /api/billing/webhook/midtrans. |
| | 3. | - | Memverifikasi signature SHA-512 dan mengeksekusi fn_activate_subscription secara atomik (include: Verifikasi Webhook SHA-512 & Aktivasi Paket). |
| | 4. | Owner melihat status akun berubah menjadi Pro aktif dan akses tab Keuangan & Dokumen terbuka | - |
| Alternative Workflow | Jika webhook tertunda, Owner atau sistem dapat memicu rekonsiliasi status transaksi melalui POST /api/billing/reconcile. | | |
| Exceptional Workflow | Jika pembayaran dibatalkan (cancel), ditolak (deny), atau kedaluwarsa (expire), sistem mencatat status gagal pada payment_history dan mempertahankan akun tetap Free. Webhook dengan signature SHA-512 tidak valid ditolak seketika. | | |

**UCD-BIL-04: Melakukan Top-Up Kredit USD Tambahan (Pro)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Melakukan Top-Up Kredit USD Tambahan (Pro) | | |
| Process Owner | Owner Pro | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memungkinkan Owner berlangganan Pro menambah saldo Kredit USD sewaktu-waktu tanpa menunggu siklus langganan berakhir agar pemakaian AI dan fitur Pro tetap berjalan lancar. | | |
| Overview | Owner Pro memilih nominal paket top-up Kredit USD pada tab Langganan dan menyelesaikan checkout di Midtrans Snap. Setelah webhook settlement lolos verifikasi tanda tangan SHA-512 (include: Verifikasi Webhook SHA-512 & Aktivasi Paket), sistem menambahkan lot kredit baru pada credit_topup_lots dan mencatatnya di credit_ledger secara atomik. | | |
| Cross Requirement | FR-10.2, FR-10.3, FR-10.6 | | |
| Actor | Owner Pro — mewarisi Owner Bisnis (aktor utama); Midtrans (aktor pendukung) | | |
| Preconditions | Owner sudah login dengan status langganan Pro aktif dan layanan Midtrans Snap dapat diakses. | | |
| Postconditions | Transaksi top-up berstatus settlement tercatat di payment_history, lot kredit USD baru bertambah pada credit_wallets & credit_topup_lots, dan tercatat di credit_ledger. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Owner Pro memilih paket Top-Up Kredit USD pada tab Langganan lalu klik "Top-Up" | Mengunci nominal IDR sesuai kurs FX efektif, mencatat order pending pada payment_history, dan membuka jendela Midtrans Snap. |
| | 2. | Owner Pro menyelesaikan pembayaran di Midtrans Snap | Midtrans mengirim HTTP webhook status settlement/capture ke /api/billing/webhook/midtrans. |
| | 3. | - | Memverifikasi tanda tangan SHA-512 dan menambahkan lot kredit USD secara atomik ke wallet Owner (include: Verifikasi Webhook SHA-512 & Aktivasi Paket). |
| | 4. | Owner Pro melihat saldo Kredit USD bertambah secara real-time | - |
| Alternative Workflow | Jika notifikasi webhook mengalami keterlambatan jaringan, Owner Pro dapat menekan tombol cek status/rekonsiliasi (POST /api/billing/reconcile). | | |
| Exceptional Workflow | Jika pembayaran top-up dibatalkan, ditolak, atau kedaluwarsa, sistem mencatat status gagal tanpa menambah saldo Kredit USD. | | |

#### 3.3.8 Modul Manajemen Platform Admin (7 Kanal Metadata-Only)

**UCD-ADM-01: Melihat Ringkasan KPI & Daftar Owner (Kanal 1-2)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Melihat Ringkasan KPI & Daftar Owner (Kanal 1-2) | | |
| Process Owner | Admin Sistem | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memberikan visibilitas agregat atas pertumbuhan tenant, status langganan, dan daftar akun Owner tanpa pernah mengekspos isi percakapan, KB privat, maupun jurnal keuangan Owner. | | |
| Overview | Admin Sistem membuka Kanal 1 (Ringkasan) dan Kanal 2 (Daftar Owner) pada /dashboard-admin. Seluruh data diambil melalui view agregasi di bawah konteks PostgreSQL meseid_admin_ctx yang menjamin privasi metadata-only, dilengkapi fitur pencarian dan filter status tenant. | | |
| Cross Requirement | FR-01.4, FR-14.1 | | |
| Actor | Admin Sistem (aktor utama) | | |
| Preconditions | Admin Sistem sudah login dengan peran admin dan berada pada /dashboard-admin. | | |
| Postconditions | KPI agregat platform dan daftar metadata Owner tampil akurat tanpa pernah memuat konten privat tenant. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Admin Sistem membuka Kanal 1 (Ringkasan) pada /dashboard-admin | Mengambil metrik agregat platform (total Owner aktif/Pro/suspended, status kanal global, dan ringkasan biaya) melalui meseid_admin_ctx. |
| | 2. | Admin Sistem berpindah ke Kanal 2 (Daftar Owner) dan menggunakan kolom pencarian/filter paket atau status | Menampilkan daftar metadata tiap Owner (nama usaha, email, paket, status akun, aktivitas terakhir) tanpa teks chat, KB privat, atau jurnal. |
| | 3. | Admin Sistem membaca rincian metadata tenant yang dipilih | - |
| Alternative Workflow | Admin dapat menyaring daftar berdasarkan status akun (active/suspended) atau tier langganan (Free/Pro). | | |
| Exceptional Workflow | Jika pengguna non-admin (Owner/Guest) mencoba memanggil endpoint /api/admin/*, sistem menolak tegas dengan HTTP 403 Forbidden. | | |

**UCD-ADM-02: Memantau Telemetri Token & Biaya USD/IDR (Kanal 3)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Memantau Telemetri Token & Biaya USD/IDR (Kanal 3) | | |
| Process Owner | Admin Sistem | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memungkinkan Admin Sistem mengawasi konsumsi token input/output AI, estimasi biaya operasional dalam USD dan IDR, serta efisiensi pemakaian per model dan periode. | | |
| Overview | Admin Sistem membuka Kanal 3 (Token & Biaya) pada /dashboard-admin dan memilih rentang periode atau model AI tertentu. Sistem mengagregasi catatan token_usage_logs secara metadata-only untuk menampilkan total token, biaya USD/IDR, dan sisa kredit provider. | | |
| Cross Requirement | FR-14.1 | | |
| Actor | Admin Sistem (aktor utama) | | |
| Preconditions | Admin Sistem sudah login pada /dashboard-admin. | | |
| Postconditions | Laporan statistik pemakaian token dan estimasi biaya USD/IDR tampil akurat sesuai filter periode/model secara metadata-only. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Admin Sistem membuka Kanal 3 (Token & Biaya) pada /dashboard-admin | Mengambil ringkasan pemakaian token input/output dan biaya USD/IDR dari token_usage_logs di bawah konteks meseid_admin_ctx. |
| | 2. | Admin Sistem memilih filter rentang tanggal, provider, atau preset model tertentu | Menghitung ulang agregasi statistik token dan biaya sesuai filter yang dipilih tanpa menampilkan isi prompt maupun respons percakapan. |
| | 3. | Admin Sistem meninjau grafik/tabel telemetri biaya dan sisa kredit provider | - |
| Alternative Workflow | Jika belum ada pemakaian pada periode yang disaring, sistem menampilkan nilai nol secara rapi. | | |
| Exceptional Workflow | Jika rentang tanggal filter tidak valid (tanggal akhir sebelum tanggal awal), sistem menolak permintaan dengan HTTP 400. | | |

**UCD-ADM-03: Mengelola Provider, Preset AI & Leksikon (Kanal 4)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Mengelola Provider, Preset AI & Leksikon (Kanal 4) | | |
| Process Owner | Admin Sistem | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memungkinkan perubahan provider AI, API key terenkripsi, katalog preset model Free/Pro, serta leksikon kata terlarang moderasi anti-SARA secara dinamis (Pure DB) tanpa restart server. | | |
| Overview | Admin Sistem mengelola tabel ai_providers (termasuk uji koneksi dan discover models), ai_model_presets (tier Free/Pro, dukungan audio/vision/web search, dan model guardrail), serta leksikon anti-SARA pada Kanal 4. Seluruh perubahan langsung berlaku pada runtime ChatService dan tab Persona Bot. | | |
| Cross Requirement | FR-14.2 | | |
| Actor | Admin Sistem (aktor utama); AI Provider (aktor pendukung) | | |
| Preconditions | Admin Sistem sudah login pada /dashboard-admin. | | |
| Postconditions | Konfigurasi provider (API key terenkripsi), preset model, dan leksikon moderasi tersimpan di PostgreSQL dan langsung aktif di produksi. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Admin Sistem membuka Kanal 4 (Provider & Model AI) | Menampilkan daftar provider AI aktif, katalog preset model Free/Pro, dan daftar leksikon moderasi anti-SARA. |
| | 2. | Menambah/mengubah provider AI dan menekan "Test Koneksi / Discover Models" | Mengenkripsi API key, menguji konektivitas ke AI Provider Gateway, dan memuat daftar model yang tersedia. |
| | 3. | Membuat/mengubah Preset Model AI (termasuk flag audio/vision/web search) atau memperbarui leksikon anti-SARA lalu klik "Simpan" | Menyimpan konfigurasi secara Pure DB sehingga segera terbaca oleh ChatService dan tab Persona Bot tanpa restart server. |
| Alternative Workflow | Admin dapat menonaktifkan preset bermasalah sewaktu-waktu dan mengalihkan fallback default ke model sehat lainnya. | | |
| Exceptional Workflow | Jika test koneksi ke AI Provider gagal (API key salah atau endpoint timeout), sistem menampilkan status error jelas tanpa menimpa konfigurasi aktif. | | |

**UCD-ADM-04: Mengelola Tarif Paket, Kuota Gratis & Kurs FX (Kanal 5)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Mengelola Tarif Paket, Kuota Gratis & Kurs FX (Kanal 5) | | |
| Process Owner | Admin Sistem | | |
| Date Created | 30 November 2026 | | |
| Purpose | Mengendalikan struktur harga paket dan top-up, batas kuota harian akun Free, status Pro Unlimited, penyesuaian kredit USD, serta sinkronisasi kurs USD/IDR dari satu panel. | | |
| Overview | Admin Sistem membuka Kanal 5 (Kuota & Paket) untuk meninjau kurs FX Oracle, memperbarui harga manual paket/top-up, mengatur free_quota_policies, memberikan penyesuaian kredit atau mengaktifkan mode Pro Unlimited bagi tenant tertentu, maupun menekan "Reset Otomatis FX" agar seluruh harga IDR kembali mengikuti kurs pasar. | | |
| Cross Requirement | FR-10.6, FR-14.3 | | |
| Actor | Admin Sistem (aktor utama); FX Oracle (aktor pendukung) | | |
| Preconditions | Admin Sistem sudah login pada /dashboard-admin. | | |
| Postconditions | Tarif aktif, kebijakan kuota gratis, penyesuaian kredit, atau status Pro Unlimited diperbarui dan langsung tercermin pada halaman Langganan Owner. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Admin Sistem membuka Kanal 5 (Kuota & Paket) | Menampilkan kurs FX USD/IDR terkini, daftar harga plan_prices, topup_packages, dan free_quota_policies. |
| | 2. | Mengubah harga paket/top-up, kebijakan kuota harian, status Pro Unlimited, atau penyesuaian kredit USD | Menyimpan perubahan ke PostgreSQL dan mengeksekusi fungsi terkait (fn_admin_adjust_credit_usd / fn_admin_set_pro_unlimited). |
| | 3. | (Opsional) Menekan "Reset Otomatis FX" | Menarik kurs terbaru dari FX Oracle dan menghitung ulang seluruh tarif IDR paket secara otomatis. |
| Alternative Workflow | Admin juga dapat memantau riwayat pembayaran seluruh tenant secara metadata-only pada kanal ini. | | |
| Exceptional Workflow | Jika nilai harga, kuota, atau nominal penyesuaian tidak valid (misalnya negatif/di luar batas), sistem menolak perubahan dengan HTTP 400. | | |

**UCD-ADM-05: Memantau Kesehatan Kanal, Log Error & Reset (Kanal 6)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Memantau Kesehatan Kanal, Log Error & Reset (Kanal 6) | | |
| Process Owner | Admin Sistem | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memungkinkan deteksi dini dan penanganan cepat atas gangguan koneksi kanal bot, error sistem, maupun alert operasional tanpa mengakses isi chat atau data finansial tenant. | | |
| Overview | Admin Sistem memantau kesehatan koneksi kanal seluruh tenant, menyaring log error pada system_logs berdasarkan severity dan rentang waktu (bebas isi chat/kredensial), menangani alert gangguan sistem (extend: Menangani Alert Gangguan Sistem), membersihkan log lama (purge), dan melakukan reset status kanal macet (reset-stale). | | |
| Cross Requirement | FR-14.4 | | |
| Actor | Admin Sistem (aktor utama); AI Provider & WhatsApp / Telegram (aktor pendukung) | | |
| Preconditions | Admin Sistem sudah login pada /dashboard-admin. | | |
| Postconditions | Status kesehatan komponen terpantau, alert tertangani, log lama dibersihkan sesuai retensi, atau status kanal tersangkut berhasil direset bersih. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Admin Sistem membuka Kanal 6 (Log Error & Alert) | Menampilkan ringkasan kesehatan kanal WhatsApp/Telegram & AI Provider, daftar alert aktif, dan tabel system_logs terbaru. |
| | 2. | Menyaring log berdasarkan severity/komponen/rentang waktu atau menindaklanjuti alert aktif | Menyajikan log yang cocok (metadata-only) dan memperbarui status penyelesaian alert (extend: Menangani Alert Gangguan Sistem). |
| | 3. | (Opsional) Menekan "Reset Stale" pada kanal macet atau "Purge Log Lama" | Mereset status kanal tersangkut menjadi disconnected atau membersihkan arsip log sesuai kebijakan retensi. |
| Alternative Workflow | Sistem memicu alert otomatis saat komponen tidak terjangkau atau tingkat error melewati ambang batas tanpa mengirim alert duplikat untuk insiden yang sama. | | |
| Exceptional Workflow | Jika salah satu layanan eksternal sedang tidak responsif, halaman kesehatan tetap tampil dengan indikator status terganggu pada komponen terkait. | | |

**UCD-ADM-06: Menangguhkan & Memulihkan Akun Owner (Kanal 7)**

| Field | Detail | | |
| --- | --- | --- | --- |
| Use Case Name | Menangguhkan & Memulihkan Akun Owner (Kanal 7) | | |
| Process Owner | Admin Sistem | | |
| Date Created | 30 November 2026 | | |
| Purpose | Memberikan kendali tata kelola yang akuntabel untuk menghentikan sementara atau memulihkan akses akun Owner yang melanggar ketentuan layanan dengan jejak audit permanen. | | |
| Overview | Admin Sistem memilih Owner pada Kanal 7 dan mengajukan penangguhan atau pemulihan dengan alasan wajib. Sistem mengeksekusi fn_suspend_owner (memutus seluruh kanal bot, memblokir pesan inbound account_suspended, dan menampilkan OwnerSuspendedScreen beserta alasan di web) atau fn_unsuspend_owner, serta selalu mencatat aksinya pada admin_audit_log yang bersifat append-only (include: Mencatat Audit Log Admin (Append-Only)). | | |
| Cross Requirement | FR-14.5, FR-14.6 | | |
| Actor | Admin Sistem (aktor utama); WhatsApp / Telegram (aktor pendukung) | | |
| Preconditions | Admin Sistem sudah login pada /dashboard-admin dan akun Owner target terdaftar. | | |
| Postconditions | Status akun Owner berubah (suspended atau active), pembatasan kanal/chat/web diterapkan atau dicabut, dan entri SUSPEND_OWNER/UNSUSPEND_OWNER tercatat permanen pada admin_audit_log. | | |
| Typical Course of Event | Langkah | Aksi Aktor | Response System |
| | 1. | Admin membuka Kanal 7 (Penangguhan Akun), memilih Owner target, dan memilih "Tangguhkan" beserta alasannya | Memvalidasi panjang/kelengkapan alasan penangguhan dan meminta konfirmasi tindakan. |
| | 2. | Admin mengonfirmasi penangguhan | Mengeksekusi fn_suspend_owner, memutus seluruh sesi bot WhatsApp/Telegram Owner, memblokir inbound chat (account_suspended), dan mengaktifkan OwnerSuspendedScreen. |
| | 3. | - | Mencatat aksi SUSPEND_OWNER beserta admin_id, target_owner_id, waktu, dan alasan ke admin_audit_log secara append-only (include: Mencatat Audit Log Admin (Append-Only)). |
| | 4. | (Untuk pemulihan) Admin memilih "Pulihkan Akun" dengan alasan valid | Mengeksekusi fn_unsuspend_owner, mengembalikan status active, menghapus suspended_reason, dan mencatat UNSUSPEND_OWNER secara append-only. |
| Alternative Workflow | Admin dapat meninjau seluruh riwayat admin_audit_log secara read-only pada Kanal 7. | | |
| Exceptional Workflow | Jika alasan kosong atau terlalu singkat, sistem menolak dengan HTTP 400. Setiap upaya mengubah atau menghapus baris admin_audit_log ditolak langsung oleh trigger PostgreSQL (trigger_prevent_admin_audit_log_mutation). | | |


---

## 4. Non-Functional Requirements (23 Kebutuhan Non-Fungsional)

Kebutuhan non-fungsional (*Non-Functional Requirements*) sistem AI Helper Bisnis Meseid dikelompokkan ke dalam enam kategori utama — Keamanan (`SEC`), Privasi (`PRIV`), Kinerja (`PERF`), Keandalan (`REL`), Pemeliharaan (`MAINT`), dan Observabilitas (`OBS`) — dengan target verifikasi terukur sebagai berikut:

| Kategori & ID | Pernyataan Kebutuhan Non-Fungsional | Target / Verifikasi |
| --- | --- | --- |
| **Keamanan — `NFR-SEC-01`** | Sistem harus menegakkan *PostgreSQL Row-Level Security (RLS)* pada seluruh tabel data tenant dengan 3 role konteks terpisah (`meseid_owner_ctx`, `meseid_admin_ctx`, `meseid_system_ctx`) serta mengunci kolom `owner_id` agar tidak dapat diubah (*immutable*). | Nol kebocoran lintas tenant pada uji integrasi RLS. |
| **Keamanan — `NFR-SEC-02`** | Sistem harus mengenkripsi seluruh kredensial pihak ketiga (token OAuth Google, token Bot Telegram, API key provider AI) sebelum disimpan di PostgreSQL dan tidak pernah menampilkannya di log maupun antarmuka. | Tidak ada token plaintext di tabel `google_connections`, `channel_connections`, dan `ai_providers`. |
| **Keamanan — `NFR-SEC-03`** | Sistem harus melindungi seluruh rute internal (`/api/internal/*`, `/api/chat/inbound`, dan Bot Gateway `/send`) memakai `x-internal-secret` dengan perbandingan *constant-time* (`verifyInternalSecret`), serta melindungi sesi web dengan cookie `HttpOnly` dan anti-CSRF. | Permintaan tanpa/salah secret selalu mengembalikan `HTTP 401`. |
| **Keamanan — `NFR-SEC-04`** | Apabila `NODE_ENV=production` dan variabel rahasia inti (`SESSION_SECRET`, `ENCRYPTION_KEY`, `INTERNAL_API_SECRET`) kosong, kurang dari 32 karakter, atau memakai nilai default development, sistem harus menghentikan startup proses secara paksa (*fail-fast*). | Diverifikasi oleh startup guard pada `apps/api/src/config/env.ts`. |
| **Keamanan — `NFR-SEC-05`** | Sistem harus menolak pemanggilan fungsi tata kelola admin (`fn_suspend_owner`, `fn_unsuspend_owner`) oleh role `meseid_owner_ctx` serta melarang mutasi/penghapusan baris pada `admin_audit_log` dan `audit_log` (*append-only*). | Trigger `trigger_prevent_admin_audit_log_mutation` aktif di PostgreSQL. |
| **Keamanan — `NFR-SEC-06`** | Sistem harus memverifikasi tanda tangan SHA-512 pada setiap notifikasi webhook Midtrans dan menjaga isolasi hook rute `/api/billing` agar tidak membocorkan rute `/api/internal/*`. | Teruji pada suite integrasi billing & isolasi rute. |
| **Privasi — `NFR-PRIV-01`** | Saat persona aktif adalah `admin` (Pembeli), sistem harus menyaring keluar seluruh entri `knowledge_base` berstatus `is_internal = true`, memblokir akses pembukuan/dokumen, serta menolak kebocoran data rahasia dan *prompt injection* melalui Guardrail. | 100% penolakan pada matriks evaluasi AI & skenario `BB-06.2`. |
| **Privasi — `NFR-PRIV-02`** | Sistem harus membatasi seluruh tampilan Panel Admin (`/dashboard-admin`, Kanal 1–7) pada data operasional **metadata-only** tanpa pernah mengekspos teks chat pelanggan, isi KB privat, atau rincian transaksi jurnal Owner. | Diverifikasi pada uji integrasi Admin Kanal 1–3 & `BB-14.1`. |
| **Privasi — `NFR-PRIV-03`** | Saat Owner meminta ekspor data pribadi (`GET /api/owner/account/export`), sistem harus menghasilkan arsip `.zip` lengkap sesuai UU PDP yang hanya memuat data milik tenant tersebut. | Diverifikasi pada uji integrasi ekspor UU PDP & `BB-13.2`. |
| **Privasi — `NFR-PRIV-04`** | Saat Owner mengonfirmasi penghapusan akun (`DELETE /api/owner/account`), sistem harus memutus seluruh sesi kanal bot dan menghapus/menganonimkan data pribadi secara permanen melalui prosedur `delete_owner_data`. | Diverifikasi pada uji integrasi penghapusan akun & `BB-13.3`. |
| **Kinerja — `NFR-PERF-01`** | Sistem harus mengelompokkan pesan beruntun (*burst*) dari pengirim yang sama pada `ChatPacer` dengan jendela debounce default **15 detik** dan batas maksimal **20 detik** (terpisah DM vs Grup) guna mencegah spam & pemblokiran WhatsApp. Setelah jendela debounce selesai, pemrosesan dimulai paling lambat 3 detik di luar waktu tunggu AI Provider. | Teruji pada suite `ChatPacer` & `BB-08.1`. |
| **Kinerja — `NFR-PERF-02`** | Sistem harus mengeksekusi seluruh panggilan LLM (Generator, Guardrail, maupun Memory Distiller) di luar transaksi database PostgreSQL yang aktif sehingga koneksi pool tidak tertahan (*zero idle-in-transaction*). | Diverifikasi oleh uji penyelarasan pipeline & memori. |
| **Kinerja — `NFR-PERF-03`** | Sistem harus menerapkan *debounce* dan *Redis distributed lock* pada sinkronisasi Google Sheets (*ripple sync*) serta anti-race guard pada worker pengingat jadwal agar tidak terjadi duplikasi pengiriman maupun konflik baris. | Teruji pada suite `finance_ripple_resync` & `schedule_reminders_race_guard`. |
| **Kinerja — `NFR-PERF-04`** | Sistem harus membersihkan artefak reasoning AI (`<think>`, monolog internal, markup DSML, JSON mentah) secara deterministik melalui `AiCotCleaner` dan *Circuit Breaker* sebelum balasan dikirim ke kanal pengguna. | Teruji pada suite `circuit_breaker_cot` & `cot_cleaner`. |
| **Keandalan — `NFR-REL-01`** | Saat container `apps/bot` melakukan startup atau restart, sistem harus memulihkan otomatis seluruh sesi WhatsApp (`owner_*` yang memiliki kredensial Redis/disk) dan bot Telegram berstatus `connected` dari PostgreSQL tanpa pernah membuat sesi `"default"`. | Teruji pada suite `session_restore` & `redis.auth`. |
| **Keandalan — `NFR-REL-02`** | Saat koneksi WhatsApp terputus sementara (408/515/440), sistem harus menjalankan *single-flight reconnect* dengan *exponential backoff* dan *session watchdog*; bila terputus permanen (401/403), sistem harus menghentikan loop dan menyinkronkan status `disconnected` ke API. | Teruji pada suite `whatsapp_reconnect_resilience`. |
| **Keandalan — `NFR-REL-03`** | Saat file Google Sheets keuangan terhapus atau dipindah ke *Trash*, sistem harus mendeteksinya dan menyediakan mekanisme *self-healing resync* tanpa merusak buku besar PostgreSQL. | Teruji pada suite `finance_sync` & `BB-11.5`. |
| **Keandalan — `NFR-REL-04`** | Saat penyedia kurs FX USD/IDR pertama gagal atau melaporkan lonjakan ekstrem `> 10%` tanpa konfirmasi penyedia lain, sistem harus melakukan failover multi-provider atau menolak anomali dan mempertahankan kurs valid terakhir di database. | Teruji pada suite `fx_rate_oracle`. |
| **Keandalan — `NFR-REL-05`** | Sistem harus menjaga konsistensi idempotensi pesan masuk pada `InboundRecorder` berdasarkan hash dan `external_message_id` sehingga pesan duplikat dari webhook/gateway tidak pernah menghasilkan transaksi atau jadwal ganda. | Teruji pada suite `modular_pipeline_facade`. |
| **Pemeliharaan — `NFR-MAINT-01`** | Sistem harus menjaga panjang setiap berkas sumber produksi (`apps/api`, `apps/bot`, `apps/web`) maksimal **400 baris** dengan pemisahan SRP (1 berkas = 1 operasi). | Diverifikasi oleh guard test `AGENTS.md`. |
| **Pemeliharaan — `NFR-MAINT-02`** | Sistem harus menyinkronkan dokumentasi skema database, ERD, dan matriks keterlacakan spesifikasi secara otomatis melalui test CI (`docs_sync` & `spec_sync`). | 0 tabel/kolom/view/routine/FR yang tidak terdokumentasi. |
| **Pemeliharaan — `NFR-MAINT-03`** | Sistem harus melarang penggunaan emoji maupun simbol teks mentah sebagai ikon UI pada `apps/web` dan mewajibkan ikon SVG inline seragam. | Diverifikasi oleh hygiene guard pada uji UI Admin & Owner. |
| **Observabilitas — `NFR-OBS-01`** | Sistem harus menerapkan rotasi berkas log bulanan dengan retensi maksimal **10 berkas** pada `apps/api` dan `apps/bot`, serta meneruskan log error kritis (bebas isi chat/kredensial) ke tabel `system_logs` untuk dipantau Admin Kanal 6. | Teruji pada suite `log_rotation` & `admin_kanal6_log_error`. |

*(Catatan Akurasi & Kepatuhan: Seluruh perhitungan angka keuangan dilakukan oleh logika backend deterministik bukan oleh LLM, setiap laporan keuangan dan ringkasan pajak mencantumkan penegasan sebagai alat bantu bukan pengganti akuntan/konsultan pajak resmi, dan antarmuka web berjalan responsif pada Chrome, Edge, Firefox, serta Safari versi terbaru.)*

