# Spesifikasi Domain 10: Pengaturan Owner (UU PDP) & Panel Admin Operasional (Kanal 1–7)

> **Dokumen:** `docs/specs/domains/10-admin-governance-pdp.spec.md`  
> **Cakupan Requirement:** `FR-13` (Pengaturan Owner, Ganti Nomor WA, Ekspor & Hapus Akun UU PDP), `FR-14` (Panel Admin Kanal 1–7 Metadata-Only & Penangguhan Akun)  
> **Aktor:** `ACT-02` (Owner Free), `ACT-03` (Owner Pro), `ACT-06` (System Admin)

---

## 1. Ringkasan Domain & Aturan Bisnis Mutlak (*Invariants*)

Domain ini mencakup dua sisi tata kelola: (1) kontrol penuh Owner atas profil, perpindahan nomor WA Owner, serta hak privasi **UU PDP** (ekspor `.zip` & penghapusan akun permanen), dan (2) Panel Operasional **System Admin** (Kanal 1–7) untuk mengawasi kesehatan sistem, mengelola AI Pure DB, tarif FX, dan penangguhan/pemulihan akun secara aman.

**Invariants:**
- **Admin Metadata-Only:** Seluruh query Admin berjalan di bawah `meseid_admin_ctx` pada view agregasi (`v_admin_owners`, `v_admin_token_usage`, `v_admin_system_health`) tanpa pernah mengakses isi percakapan, KB privat, atau rincian jurnal owner.
- **Append-Only Audit Trail:** Setiap aksi penangguhan (`SUSPEND_OWNER`) dan pemulihan (`UNSUSPEND_OWNER`) dicatat di `admin_audit_log` yang dilindungi trigger `trigger_prevent_admin_audit_log_mutation` agar tidak dapat diubah/dihapus bahkan oleh admin.
- **Double-Barrier Account Suspension:** Ketika owner berstatus `suspended`, seluruh kanal koneksi diubah ke `disconnected`, layar web menampilkan `OwnerSuspendedScreen`, dan `ChatService` tetap menolak pesan masuk (`reason: 'account_suspended'`) bahkan jika status kanal dipaksa `connected`.

---

## 2. Kebutuhan Fungsional (`FR-13` & `FR-14`) — Format EARS

| ID | Pernyataan Kebutuhan (EARS) | Prioritas |
| :--- | :--- | :---: |
| `FR-13.1` | `WHEN` Owner memperbarui profil usaha atau mengganti nomor WhatsApp pribadinya (`PUT /api/owner/profile`), `THE SYSTEM SHALL` menormalisasi nomor (`08`/`+62`/`62`), langsung memindahkan pengenalan hak Owner/Asisten serta proteksi whitelist ke nomor baru, dan mencabut hak Owner dari nomor lama. | `P0` |
| `FR-13.2` | `WHEN` Owner meminta ekspor data pribadi (`GET /api/owner/account/export`), `THE SYSTEM SHALL` mengemas seluruh data profil, KB, jadwal, dan log milik tenant tersebut ke dalam arsip `.zip` siap unduh sesuai UU PDP. | `P1` |
| `FR-13.3` | `WHEN` Owner mengirimkan konfirmasi penghapusan akun (`DELETE /api/owner/account`), `THE SYSTEM SHALL` memutus seluruh sesi bot WA/Telegram, menjalankan prosedur `delete_owner_data`, dan menghapus sesi autentikasi secara permanen. | `P1` |
| `FR-14.1` | `WHEN` System Admin membuka Kanal 1 (**Ringkasan** — `GET /api/admin/overview`), Kanal 2 (**Daftar Owner** — `GET /api/admin/owners`), dan Kanal 3 (**Token & Biaya** — `GET /api/admin/telemetry/tokens`), `THE SYSTEM SHALL` menyajikan KPI, daftar tenant, dan pemakaian biaya USD/IDR secara *metadata-only*. | `P1` |
| `FR-14.2` | `WHEN` System Admin mengelola provider AI (`ai_providers`) atau preset model (`ai_model_presets`) di Kanal 4 (`GET/POST/PUT/PATCH/DELETE /api/admin/ai/providers` & `/presets`, termasuk test koneksi & discover models), `THE SYSTEM SHALL` menyimpan perubahan secara *Pure DB* yang langsung berlaku di runtime chat dan tab Persona Bot tanpa restart server. | `P1` |
| `FR-14.3` | `WHEN` System Admin mengubah harga manual paket/top-up, kebijakan kuota gratis, mode Pro Unlimited, atau menekan **Reset Otomatis FX** di Kanal 5 (`/api/admin/billing/*`), `THE SYSTEM SHALL` memperbarui tarif aktif dan menghitung ulang harga IDR mengikuti kurs FX terbaru. | `P2` |
| `FR-14.4` | `WHEN` System Admin memantau Kanal 6 (**Log Error & Alert** — `GET /api/admin/ops/logs`, `/ops/alerts`, `/ops/channels-health`), `THE SYSTEM SHALL` mendukung filter severity/rentang waktu, manajemen alert operasional, pembersihan log lama (`purge`), dan reset status kanal macet (`reset-stale`). | `P2` |
| `FR-14.5` | `WHEN` System Admin menangguhkan akun Owner di Kanal 7 (`POST /api/admin/owners/:ownerId/suspend`) dengan alasan valid (alasan terlalu singkat ditolak `HTTP 400`), `THE SYSTEM SHALL` mengeksekusi `fn_suspend_owner`, memutus koneksi kanal, menampilkan `OwnerSuspendedScreen` beserta alasan di browser Owner, memblokir inbound chat (`account_suspended`), dan mencatat `SUSPEND_OWNER` di `admin_audit_log`. | `P0` |
| `FR-14.6` | `WHEN` System Admin memulihkan akun Owner (`POST /api/admin/owners/:ownerId/unsuspend`) dengan alasan valid, `THE SYSTEM SHALL` mengeksekusi `fn_unsuspend_owner`, mengembalikan `status = 'active'` serta menghapus `suspended_reason`, dan mencatat `UNSUSPEND_OWNER` secara *append-only* di `admin_audit_log`. | `P0` |

---

## 3. Kontrak Antarmuka

- **HTTP Endpoints (`apps/api`):**
  - Pengaturan Owner: `GET /api/owner/profile`, `PUT /api/owner/profile`, `GET /api/owner/account/export`, `DELETE /api/owner/account`
  - Admin Kanal 1–3: `GET /api/admin/overview`, `GET /api/admin/owners`, `GET /api/admin/owners/:ownerId`, `GET /api/admin/telemetry/tokens`, `GET /api/admin/telemetry/provider-credits`
  - Admin Kanal 4: `/api/admin/ai/providers*`, `/api/admin/ai/presets*`, `/api/admin/moderation/lexicons*`
  - Admin Kanal 5: `/api/admin/billing/fx-status`, `/plan-prices/*`, `/topup-packages/*`, `/pricing/reset-all-auto`, `/payments*`, `/grant-credit`, `/free-policies`, `/pro-mode`
  - Admin Kanal 6: `/api/admin/ops/alerts*`, `/api/admin/ops/logs*`, `/api/admin/ops/channels-health`, `/api/admin/ops/channels/:ownerId/reset-stale`
  - Admin Kanal 7: `POST /api/admin/owners/:ownerId/suspend`, `POST /api/admin/owners/:ownerId/unsuspend`, `GET /api/admin/audit-logs`
- **Database (`PostgreSQL`):**
  - Tabel: `owners`, `users`, `admin_audit_log`, `audit_log`, `alerts`, `system_logs`, `ai_providers`, `ai_model_presets`, `plan_prices`, `topup_packages`, `free_quota_policies`
  - Views: `v_admin_owners`, `v_admin_token_usage`, `v_admin_system_health`
  - Functions/Triggers: `fn_suspend_owner`, `fn_unsuspend_owner`, `delete_owner_data`, `fn_admin_adjust_credit_usd`, `fn_admin_set_pro_unlimited`, `trigger_prevent_admin_audit_log_mutation`
- **UI Panels (`apps/web`):**
  - Owner: [`apps/web/src/panels/users/pengaturan/`](../../../apps/web/src/panels/users/pengaturan/)
  - Admin (7 Kanal): [`apps/web/src/panels/admin/`](../../../apps/web/src/panels/admin/)

---

## 4. Transisi Status & Kasus Batas
- Siklus Akun Owner: `active -> [fn_suspend_owner] -> suspended (disconnect channels + block chat + OwnerSuspendedScreen) -> [fn_unsuspend_owner] -> active`.
- Security Boundary: percobaan `meseid_owner_ctx` memanggil `fn_suspend_owner` / `fn_unsuspend_owner` atau percobaan `meseid_admin_ctx` menjalankan `DELETE FROM admin_audit_log` wajib gagal di level PostgreSQL.

---

## 5. Pemetaan Verifikasi
- **Whitebox Unit & Integration:**
  - [`pengaturan_profile_export_erasure.integration.test.ts`](../../../apps/api/tests/integration/owner/pengaturan_profile_export_erasure.integration.test.ts), [`owner_phone_change_telegram_otp.integration.test.ts`](../../../apps/api/tests/integration/bot/owner_phone_change_telegram_otp.integration.test.ts), [`whatsapp_owner_recognition.integration.test.ts`](../../../apps/api/tests/integration/bot/whatsapp_owner_recognition.integration.test.ts)
  - [`admin_kanal1_ringkasan.integration.test.ts`](../../../apps/api/tests/integration/admin/admin_kanal1_ringkasan.integration.test.ts), [`admin_kanal2_daftar_owner.integration.test.ts`](../../../apps/api/tests/integration/admin/admin_kanal2_daftar_owner.integration.test.ts), [`admin_kanal3_token_biaya.integration.test.ts`](../../../apps/api/tests/integration/admin/admin_kanal3_token_biaya.integration.test.ts), [`admin_kanal4_provider_model_ai.integration.test.ts`](../../../apps/api/tests/integration/admin/admin_kanal4_provider_model_ai.integration.test.ts), [`admin_kanal5_kuota_paket.integration.test.ts`](../../../apps/api/tests/integration/admin/admin_kanal5_kuota_paket.integration.test.ts), [`admin_kanal6_log_error.integration.test.ts`](../../../apps/api/tests/integration/admin/admin_kanal6_log_error.integration.test.ts), [`admin_kanal7_penangguhan_akun.integration.test.ts`](../../../apps/api/tests/integration/admin/admin_kanal7_penangguhan_akun.integration.test.ts)
  - Web (1 Owner + 7 Admin Panels): [`pengaturan.ui.test.ts`](../../../apps/web/src/panels/users/pengaturan/pengaturan.ui.test.ts), [`ringkasan.ui.test.ts`](../../../apps/web/src/panels/admin/ringkasan/ringkasan.ui.test.ts), [`daftar-owner.ui.test.ts`](../../../apps/web/src/panels/admin/daftar-owner/daftar-owner.ui.test.ts), [`token-biaya.ui.test.ts`](../../../apps/web/src/panels/admin/token-biaya/token-biaya.ui.test.ts), [`provider-model-ai.ui.test.ts`](../../../apps/web/src/panels/admin/provider-model-ai/provider-model-ai.ui.test.ts), [`kuota-paket.ui.test.ts`](../../../apps/web/src/panels/admin/kuota-paket/kuota-paket.ui.test.ts), [`log-error.ui.test.ts`](../../../apps/web/src/panels/admin/log-error/log-error.ui.test.ts), [`penangguhan-akun.ui.test.ts`](../../../apps/web/src/panels/admin/penangguhan-akun/penangguhan-akun.ui.test.ts)
- **Blackbox Scenarios:** `BB-13.1`, `BB-13.2`, `BB-13.3`, `BB-14.1`, `BB-14.2`, `BB-14.3`, `BB-14.4`, `BB-14.5`, `BB-14.6`
