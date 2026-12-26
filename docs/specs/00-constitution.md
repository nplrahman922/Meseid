# Konstitusi Sistem & Prinsip Arsitektur — Meseid

> **Dokumen:** `docs/specs/00-constitution.md`  
> **Versi Spesifikasi:** `1.0.0` (Reverse-Engineered dari implementasi produksi aktif)  
> **Tanggal:** 2026-11-27  
> **Status:** Aktif (*Single Source of Truth*)

Dokumen ini menetapkan aturan dasar (*non-negotiable invariants*), daftar aktor sistem, dan prinsip arsitektur yang mengikat seluruh spesifikasi domain di [domains/](./domains/) serta implementasi pada `apps/api`, `apps/bot`, dan `apps/web`.

---

## 1. Visi & Ruang Lingkup Produk

**Meseid** adalah platform SaaS *multi-tenant* berbasis AI untuk UMKM dan bisnis di Indonesia yang menggabungkan:
1. **Admin Toko AI (Eksternal):** Melayani pertanyaan pelanggan 24/7 melalui WhatsApp dan Telegram berdasarkan *Knowledge Base* publik, jam operasional resmi, serta alur reservasi/booking 2-langkah.
2. **Asisten Bisnis Pribadi (Internal Owner):** Membantu pemilik usaha mengelola jadwal tunggal & majemuk (sinkron 2 arah Google Calendar), pembukuan akuntansi **SAK EMKM** otomatis (teks, Voice Note, & OCR nota -> Google Sheets MCP -> ekspor PDF/Excel), pembuatan dokumen bisnis & kwitansi AI-First, serta pencarian informasi real-time.
3. **Panel Operasional System Admin:** Mengelola kesehatan platform, provider & preset model AI (*Pure DB*), penetapan tarif kurs FX USD/IDR, dan tata kelola penangguhan akun secara **metadata-only** tanpa pernah mengakses isi percakapan atau data bisnis privat milik tenant.

---

## 2. Daftar Aktor Sistem (6 Role)

| Kode | Aktor | Deskripsi & Batasan Akses |
| :---: | :--- | :--- |
| `ACT-01` | **Guest (Pengunjung)** | Pengguna tanpa sesi autentikasi. Hanya dapat mengakses halaman publik (`/`, `/join-us`) dan memicu login Google OAuth. Dilarang mengakses `/dashboard`, `/overview`, `/dashboard-admin`, maupun endpoint privat `/api/*`. |
| `ACT-02` | **Owner — Paket Free** | Pemilik usaha terdaftar dengan langganan `gratis`. Memiliki akses penuh dashboard Owner (kecuali Keuangan & Dokumen yang terkunci *Pro-Only*), model AI tier `free`, serta tunduk pada kuota kredit harian (`$0.0100/hari`). |
| `ACT-03` | **Owner — Paket Pro** | Pemilik usaha dengan langganan `pro` aktif (`Pro Saldo` atau `Pro Unlimited`). Mendapat akses model Pro/multimodal (Vision, Audio, Web Search), Keuangan SAK EMKM + Google Workspace MCP, dan Dokumen Umum/Kwitansi. |
| `ACT-04` | **Pelanggan Umum** | Pengirim pesan eksternal di WhatsApp/Telegram (bukan nomor/akun Owner). Mutlak dilayani oleh persona **Admin Toko**, dilarang melihat KB Internal, dilarang mencatat transaksi/dokumen, dan hanya bisa melakukan booking jika saklar booking aktif. |
| `ACT-05` | **Anggota Grup** | Peserta di dalam grup WhatsApp/Telegram tempat bot tergabung. Hanya diproses bila grup diaktifkan Owner, tunduk pada peran grup (`admin` vs `assistant`), kebijakan kalender Opsi B, serta moderasi anti-SARA. |
| `ACT-06` | **System Admin** | Operator platform ber-role `admin` yang beroperasi di bawah PostgreSQL role `meseid_admin_ctx`. Hanya memiliki akses *metadata-only* pada Kanal 1–7 (`/dashboard-admin`) dan audit trail *append-only*. |

---

## 3. Prinsip Mutlak Sistem (*System Invariants*)

Seluruh perubahan fitur di masa depan wajib mematuhi 8 prinsip berikut tanpa pengecualian (selaras dengan [AGENTS.md](../../AGENTS.md)):

1. **Multi-Tenant RLS Mutlak (`owner_id` Isolation):**
   - Setiap data tenant di PostgreSQL dilindungi oleh *Row-Level Security (RLS)* dengan 3 konteks role terpisah: `meseid_owner_ctx`, `meseid_admin_ctx`, dan `meseid_system_ctx`.
   - Kolom `owner_id` pada tabel bisnis utama bersifat *immutable* (dijaga trigger `trigger_prevent_owner_id_change` & `trigger_prevent_nonnull_owner_id_change`).
2. **Larangan Sesi `"default"` & Kebijakan *Fail-Closed*:**
   - Setiap sesi kanal WhatsApp wajib terikat secara eksplisit ke identitas tenant dengan format `owner_<owner_id_underscored>`.
   - Sistem dilarang menginisialisasi atau melakukan fallback ke sesi `"default"`. Jika `owner_id` tidak valid atau tidak aktif, operasi wajib gagal secara tertutup (*fail-closed*).
3. **Kepemilikan Kanal 1-ke-1 (*One Number = One Tenant*):**
   - Satu nomor WhatsApp dan satu token Bot Telegram hanya boleh terhubung ke satu akun bisnis aktif. Login ulang akun yang sama diperlakukan sebagai *seamless reconnect*, sedangkan klaim oleh akun berbeda ditolak dengan peringatan keamanan.
4. **Pure DB AI Configuration & Model Alignment:**
   - Seluruh kredensial provider AI (`ai_providers`) dan racikan model (`ai_model_presets`) disimpan dan dibaca secara dinamis dari PostgreSQL — bukan hardcoded di `.env`.
   - Persona Asisten Pemilik dan Admin Toko memiliki pilihan model independen; **AI Memory Distiller** wajib selalu mengikuti model preset aktif pada persona terkait (bukan hardcoded ke satu model tetap).
5. **Kepatuhan Transaksi Database (Non-Blocking AI Calls):**
   - Panggilan jaringan eksternal ke AI/LLM, Google API, atau Midtrans dilarang dilakukan di dalam blok transaksi PostgreSQL yang masih terbuka (`withOwnerContext` / `withSystemContext`) untuk mencegah *idle-in-transaction* dan kebocoran koneksi.
6. **Privasi Bertingkat & Kepatuhan UU PDP:**
   - Informasi KB Internal (`is_internal = true`) dilarang bocor ke Pelanggan/Admin Toko; System Admin hanya melihat agregasi/metadata; Owner berhak mengekspor seluruh datanya (`.zip`) dan menghapus akun secara permanen (*Right-to-Erasure*).
7. **Arsitektur Kode Modular (`AGENTS.md`):**
   - Backend mematuhi prinsip **1 Berkas = 1 Fungsi Operasi** (`actions/`, `controllers/`, `pipeline/`) dengan batas keras **maksimal 400 baris per berkas**.
8. **Standar Antarmuka Web (`apps/web`):**
   - Dilarang menggunakan emoji atau simbol teks mentah sebagai ikon UI; seluruh ikon tombol/indikator wajib menggunakan inline SVG seragam (`stroke-width="2"`).

---

## 4. Konvensi Penulisan Spesifikasi (EARS)

Seluruh kebutuhan fungsional (`FR-XX.Y`) dan non-fungsional (`NFR-XXX-YY`) pada `docs/specs/` ditulis menggunakan sintaks **EARS (*Easy Approach to Requirements Syntax*)** agar 100% terukur dan dapat diuji:
- **Ubiquitous:** `THE SYSTEM SHALL <perilaku wajib>.`
- **Event-Driven:** `WHEN <kejadian/pemicu>, THE SYSTEM SHALL <respons sistem>.`
- **State-Driven:** `WHILE <kondisi status aktif>, THE SYSTEM SHALL <perilaku selama kondisi>.`
- **Unwanted Behavior:** `IF <kondisi gagal/pelanggaran>, THEN THE SYSTEM SHALL <tindakan pengamanan>.`
- **Optional Feature:** `WHERE <fitur/paket aktif>, THE SYSTEM SHALL <perilaku fitur>.`
