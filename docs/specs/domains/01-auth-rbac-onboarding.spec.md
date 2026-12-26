# Spesifikasi Domain 01: Autentikasi, RBAC, Onboarding & Beranda

> **Dokumen:** `docs/specs/domains/01-auth-rbac-onboarding.spec.md`  
> **Cakupan Requirement:** `FR-01` (Autentikasi & RBAC), `FR-02` (Onboarding, Profil & Zona Waktu)  
> **Aktor:** `ACT-01` (Guest), `ACT-02` (Owner Free), `ACT-03` (Owner Pro), `ACT-06` (System Admin)

---

## 1. Ringkasan Domain & Aturan Bisnis Mutlak (*Invariants*)

Domain ini mengatur pintu masuk utama pengguna ke Meseid melalui Google OAuth 2.0, isolasi role antara `owner` dan `admin`, penawaran onboarding pertama kali (`/overview`), sinkronisasi zona waktu IANA browser, serta ringkasan dashboard Beranda.

**Invariants:**
- Tidak ada rute privat (`/dashboard`, `/overview`, `/keuangan`, `/dokumen`, `/dashboard-admin`, `/api/owner/*`, `/api/admin/*`) yang dapat diakses tanpa cookie sesi JWT yang valid.
- Role `owner` dilarang mengakses `/dashboard-admin` maupun `/api/admin/*`; role `admin` dilarang mengeksekusi transaksi tenant owner.
- Saat Owner baru dibuat, trigger `on_owner_created_seed_accounts` otomatis menanamkan bagan akun (COA) bawaan sesuai `business_type` dari `default_accounts_template`.
- Pemilik usaha yang belum menautkan satu pun kanal (WhatsApp/Telegram) wajib melihat indikator peringatan *Bot belum terkonfigurasi*.

---

## 2. Kebutuhan Fungsional (`FR-01` & `FR-02`) — Format EARS

| ID | Pernyataan Kebutuhan (EARS) | Prioritas |
| :--- | :--- | :---: |
| `FR-01.1` | `WHEN` Guest mengakses `/dashboard`, `/overview`, `/keuangan`, `/dokumen`, atau `/dashboard-admin` tanpa sesi valid, `THE SYSTEM SHALL` memblokir akses dan mengalihkan (*redirect*) ke halaman login (`/join-us` atau `/`). | `P0` |
| `FR-01.2` | `WHEN` Guest menyelesaikan autentikasi Google OAuth 2.0 (`GET /api/auth/google` -> `GET /api/auth/google/callback`) dengan parameter `state` anti-CSRF yang valid, `THE SYSTEM SHALL` menerbitkan cookie sesi `HttpOnly` bertanda tangan JWT dan membuat/memuat entitas `users` serta `owners`. | `P0` |
| `FR-01.3` | `IF` pengguna ber-role `owner` mengakses rute `/dashboard-admin` atau endpoint `/api/admin/*`, `THEN THE SYSTEM SHALL` menolak akses (`HTTP 403` / redirect) dan tidak memuat data operasional admin. | `P1` |
| `FR-01.4` | `WHEN` pengguna ber-role `admin` login melalui Google OAuth, `THE SYSTEM SHALL` mengarahkan sesi ke `/dashboard-admin` dengan konteks PostgreSQL `meseid_admin_ctx` (*metadata-only*). | `P1` |
| `FR-01.5` | `WHEN` pengguna memicu logout (`POST /api/auth/logout`), `THE SYSTEM SHALL` menghapus cookie sesi secara penuh sehingga akses ulang ke halaman privat wajib melalui login kembali. | `P1` |
| `FR-02.1` | `WHEN` Owner pertama kali login dan menyelesaikan form onboarding (`POST /api/owner/onboarding`) berisi `businessName`, `businessType`, `businessDescription`, `ownerPhone`, `personalization`, dan `knowledgeBase`, `THE SYSTEM SHALL` menyimpan seluruh konfigurasi secara atomik, menandai `onboarding_completed = true`, dan mendaftarkan nomor Owner sebagai kontak terlindungi. | `P0` |
| `FR-02.2` | `IF` payload onboarding atau profil memiliki field wajib kosong, format nomor telepon tidak valid, atau `timezone` bukan format IANA yang sah, `THEN THE SYSTEM SHALL` menolak permintaan dengan `HTTP 400` beserta pesan validasi yang jelas. | `P2` |
| `FR-02.3` | `WHILE` Owner belum memiliki kanal WhatsApp maupun Telegram berstatus `connected` (`GET /api/owner/onboarding-status`), `THE SYSTEM SHALL` menampilkan `BotUnconfiguredBanner` pada Dashboard Owner yang mengarahkan ke tab **Kanal**. | `P1` |
| `FR-02.4` | `WHEN` perangkat browser Owner berada di zona waktu IANA berbeda (mis. `Asia/Makassar` / WITA) sementara profil masih default `Asia/Jakarta`, `THE SYSTEM SHALL` menawarkan sinkronisasi zona waktu satu-klik dan memperbarui profil melalui `PUT /api/owner/profile`. | `P2` |
| `FR-02.5` | `WHEN` Owner membuka tab **Beranda** (`GET /api/owner/beranda/summary`) atau kembali membuka `/overview` (`GET /api/owner/onboarding-detail`), `THE SYSTEM SHALL` menyajikan data agregasi riil tenant tersebut (*zero template/placeholder*) dan pre-fill konfigurasi dari PostgreSQL. | `P2` |

---

## 3. Kontrak Antarmuka

- **HTTP Endpoints (`apps/api`):**
  - Auth: `GET /api/auth/google`, `GET /api/auth/google/callback`, `POST /api/auth/logout`, `GET /api/auth/me`
  - Onboarding & Beranda: `POST /api/owner/onboarding`, `GET /api/owner/onboarding-status`, `GET /api/owner/onboarding-detail`, `GET /api/owner/onboarding/detail`, `POST /api/owner/onboarding/dismiss`, `GET /api/owner/beranda/summary`
- **Database (`PostgreSQL`):**
  - Tabel: `users`, `owners`, `bot_configs`, `default_accounts_template`, `accounts`
  - Trigger/Function: `on_owner_created_seed_accounts`, `seed_default_accounts`, `app_owner_id`, `app_user_id`
- **UI Panels (`apps/web`):**
  - [`apps/web/src/routes/join-us/+page.svelte`](../../../apps/web/src/routes/join-us/+page.svelte)
  - [`apps/web/src/panels/users/overview/`](../../../apps/web/src/panels/users/overview/)
  - [`apps/web/src/panels/users/beranda/`](../../../apps/web/src/panels/users/beranda/)
  - [`apps/web/src/panels/users/UserDashboard.svelte`](../../../apps/web/src/panels/users/UserDashboard.svelte)

---

## 4. Transisi Status & Kasus Batas
- `Guest (Unauthenticated) -> Authenticated Owner (onboarding_completed=false) -> Onboarding Selesai -> Dashboard Aktif`.
- `Authenticated Owner (status='suspended') -> OwnerSuspendedScreen` (seluruh tab operasional diblokir penuh; lihat Domain 10).
- Kasus batas: Draft onboarding di `localStorage` (`overview-storage.service.ts`) wajib aman pada mode SSR (`typeof window === 'undefined'`) dan bersih saat di-reset.

---

## 5. Pemetaan Verifikasi
- **Whitebox Unit & Integration:**
  - [`auth_rbac_profile_erasure.integration.test.ts`](../../../apps/api/tests/integration/auth/auth_rbac_profile_erasure.integration.test.ts)
  - [`session_tailscale_hardening.unit.test.ts`](../../../apps/api/tests/unit/security/session_tailscale_hardening.unit.test.ts)
  - [`onboarding_detail_prefill.integration.test.ts`](../../../apps/api/tests/integration/owner/onboarding_detail_prefill.integration.test.ts)
  - [`onboarding_first_login_offer.integration.test.ts`](../../../apps/api/tests/integration/owner/onboarding_first_login_offer.integration.test.ts)
  - [`beranda_summary_api.integration.test.ts`](../../../apps/api/tests/integration/owner/beranda_summary_api.integration.test.ts)
  - [`overview.ui.test.ts`](../../../apps/web/src/panels/users/overview/overview.ui.test.ts), [`beranda.ui.test.ts`](../../../apps/web/src/panels/users/beranda/beranda.ui.test.ts)
- **Blackbox Scenarios:** `BB-01.1`, `BB-01.2`, `BB-01.3`, `BB-01.4`, `BB-01.5`, `BB-02.1`, `BB-02.2`, `BB-02.3`, `BB-02.4`
