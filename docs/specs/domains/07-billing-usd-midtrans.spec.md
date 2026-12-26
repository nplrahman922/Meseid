# Spesifikasi Domain 07: Langganan Free/Pro, Kredit USD, FX Oracle & Midtrans

> **Dokumen:** `docs/specs/domains/07-billing-usd-midtrans.spec.md`  
> **Cakupan Requirement:** `FR-10` (Pro-Only Lock, Kredit USD, Kuota Harian Free, FX Oracle, Midtrans Checkout & Webhook)  
> **Aktor:** `ACT-02` (Owner Free), `ACT-03` (Owner Pro)

---

## 1. Ringkasan Domain & Aturan Bisnis Mutlak (*Invariants*)

Domain ini mengatur monetisasi berbasis **Kredit USD** (`credit_wallets`, `credit_topup_lots`, `credit_ledger`), dua mode Pro (**Pro Saldo** vs **Pro Unlimited**), kuota harian paket Free (`$0.0100/hari` dengan lazy rollover), sinkronisasi kurs USD/IDR (*FX Oracle*), penguncian fitur Pro-Only, dan pembayaran melalui Midtrans.

**Invariants:**
- **Pro-Only Lock:** Fitur Keuangan (`/api/owner/keuangan/*`) dan Dokumen (`/api/owner/dokumen/*`) mutlak terkunci untuk paket Free (`HTTP 403` + `ProFeatureLockScreen` di UI).
- **FX Anomaly Guard & Bounds:** Kurs USD/IDR hanya diterima jika berada pada rentang aman `10.000 – 35.000`; lonjakan tunggal `> 10%` tanpa konfirmasi penyedia kedua ditolak dan jatuh kembali ke kurs valid terakhir di `fx_rates`.
- **Idempotensi Pembayaran & Ledger:** Setiap mutasi saldo kredit wajib tercatat di `credit_ledger` melalui prosedur PostgreSQL (`fn_consume_credit_usd`, `fn_activate_subscription`, `fn_sync_wallet_lazy_rollover`), dan nominal IDR checkout dibulatkan ke atas kelipatan `FX_ROUNDING_STEP_IDR` (default Rp 500).
- **Route Hook Isolation:** Hook autentikasi `/api/billing` dilarang memengaruhi atau membocorkan rute `/api/internal/*`.

---

## 2. Kebutuhan Fungsional (`FR-10`) — Format EARS

| ID | Pernyataan Kebutuhan (EARS) | Prioritas |
| :--- | :--- | :---: |
| `FR-10.1` | `WHILE` Owner berstatus paket Free (atau langganan Pro telah `expired`), `THE SYSTEM SHALL` menampilkan `ProFeatureLockScreen` pada tab **Keuangan** & **Dokumen** dan menolak permintaan langsung ke `/api/owner/keuangan/*` maupun `/api/owner/dokumen/*` dengan `HTTP 403 Forbidden`. | `P0` |
| `FR-10.2` | `WHEN` Owner memulai checkout paket Pro atau top-up kredit (`POST /api/billing/checkout`) dan Midtrans mengirim webhook berstatus `settlement`/`capture` dengan SHA-512 signature valid (`POST /api/billing/webhook/midtrans`, atau melalui `POST /api/billing/reconcile`), `THE SYSTEM SHALL` mengaktifkan langganan Pro / menambah lot kredit USD secara atomik melalui `fn_activate_subscription` dan langsung membuka fitur Pro-Only. | `P1` |
| `FR-10.3` | `WHEN` transaksi pembayaran Midtrans dibatalkan (`cancel`), ditolak (`deny`), atau kedaluwarsa (`expire`), `THE SYSTEM SHALL` mencatat status gagal pada `payment_history` dan mempertahankan paket akun tetap Free tanpa menambah saldo. | `P2` |
| `FR-10.4` | `WHILE` Owner berada di paket Free dan pemakaian kredit hariannya mencapai batas kebijakan (`free_quota_policies`, default `$0.0100/hari`), `THE SYSTEM SHALL` menghentikan pemanggilan AI lebih lanjut pada hari itu dengan balasan ramah hingga siklus rollover harian berikutnya (`fn_next_day_midnight`). | `P2` |
| `FR-10.5` | `WHEN` masa aktif Pro berakhir (`current_period_end < now()`) atau saldo Pro Saldo habis (`$0`), `THE SYSTEM SHALL` melakukan *graceful fallback* ke kebijakan/model gratis (kecuali akun berstatus `Pro Unlimited`) dan mengunci kembali akses fitur Pro-Only. | `P1` |
| `FR-10.6` | `WHEN` sistem menghitung harga IDR paket/top-up (`GET /api/billing/packages`), `THE SYSTEM SHALL` membaca kurs efektif USD/IDR dari Redis/DB/FX Oracle (`getEffectiveFxRateAction`), menerapkan buffer spread FX, dan membulatkan ke atas ke kelipatan `roundingStepIdr` (`computeLockedIdrAmount`). | `P2` |

---

## 3. Kontrak Antarmuka

- **HTTP Endpoints (`apps/api` — prefix `/api/billing`):**
  - `GET /summary`, `GET /packages`, `GET /history`, `GET /ledger`, `POST /checkout`, `POST /reconcile`, `POST /webhook/midtrans`
- **Database (`PostgreSQL`):**
  - Tabel: `plans`, `plan_prices`, `subscriptions`, `topup_packages`, `credit_wallets`, `credit_topup_lots`, `credit_ledger`, `payment_history`, `free_quota_policies`, `fx_rates`, `token_usage_logs`
  - Function: `fn_activate_subscription`, `fn_consume_credit_usd`, `fn_sync_wallet_lazy_rollover`, `fn_resolve_active_free_policy`, `fn_next_day_midnight`, `fn_next_monday_midnight`, `trigger_calc_token_usage_cost`
- **UI Panel (`apps/web`):**
  - [`apps/web/src/panels/users/langganan/`](../../../apps/web/src/panels/users/langganan/)

---

## 4. Transisi Status & Kasus Batas
- Langganan: `Free (kuota harian) -> Pending Midtrans -> [Settlement: Pro Saldo / Pro Unlimited] | [Expire/Cancel: Free] -> [Period End / Saldo 0: Graceful Fallback Free]`.
- FX Failover: bila seluruh 4 penyedia kurs eksternal gagal, sistem tetap melayani transaksi dengan `db-fallback` (kurs valid terakhir).

---

## 5. Pemetaan Verifikasi
- **Whitebox Unit & Integration:**
  - [`fx_rate_oracle.unit.test.ts`](../../../apps/api/tests/unit/fx/fx_rate_oracle.unit.test.ts)
  - [`usd_billing_and_tiers.integration.test.ts`](../../../apps/api/tests/integration/billing/usd_billing_and_tiers.integration.test.ts), [`pro_modes_and_daily_quota.integration.test.ts`](../../../apps/api/tests/integration/billing/pro_modes_and_daily_quota.integration.test.ts), [`pro_finance_documents_lock.integration.test.ts`](../../../apps/api/tests/integration/billing/pro_finance_documents_lock.integration.test.ts), [`billing_internal_route_isolation.integration.test.ts`](../../../apps/api/tests/integration/billing/billing_internal_route_isolation.integration.test.ts)
  - Web: [`langganan.ui.test.ts`](../../../apps/web/src/panels/users/langganan/langganan.ui.test.ts)
- **Blackbox Scenarios:** `BB-10.1`, `BB-10.2`, `BB-10.3`, `BB-10.4`, `BB-10.5`
