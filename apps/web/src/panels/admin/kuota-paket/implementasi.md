# Blueprint Kanal Admin 5: Kuota & Paket (`kuota-paket`)

Pusat pengendalian ekonomi platform: kebijakan kuota Gratis & Promo Unlimited, pemberian kredit AI USD, pengaturan mode Pro Unlimited, pemantauan transaksi Midtrans, dan status Oracle kurs USD/IDR.

---

## 1. Fitur Frontend (`apps/web/src/panels/admin/kuota-paket/`)

### Struktur Berkas
```text
apps/web/src/panels/admin/kuota-paket/
├── implementasi.md
├── kuota-paket.types.ts
├── kuota-paket-api.service.ts
├── KuotaPaketRoot.svelte
└── components/
    ├── FxAndPlansSummaryCard.svelte     # Kurs USD/IDR live FX Oracle, FX_BUFFER_PCT, & tarif paket Pro
    ├── FreeQuotaPolicyCard.svelte       # Pengaturan free_quota_policies (harian/mingguan USD, Promo Free Unlimited global/owner)
    ├── OwnerCreditGrantCard.svelte      # Form Grant Kredit AI USD + Toggle Pro Unlimited per Owner
    └── MidtransTransactionsCard.svelte  # Tabel pantau payment_history + tombol Rekonsiliasi Manual ke Midtrans
```

### Fitur & Interaksi UI
1. **Kebijakan Kuota Gratis & Promo Unlimited (`FreeQuotaPolicyCard.svelte`):**
   - Menyambung ke endpoint `GET /api/admin/billing/free-policies` dan `PUT /api/admin/billing/free-policies` yang **sudah tersedia** di [admin.ts](../../../../../apps/api/src/routes/admin.ts#L38-L56).
   - Mengelola `dailyCreditUsd`, `weeklyCreditUsd`, `exhaustedBehavior` (`pause_ai` vs `deterministic_only`), toggle **Promo Unlimited** + rentang tanggal (`promoStartsAt` – `promoEndsAt`), serta prioritas policy global vs spesifik owner.
2. **Grant Kredit USD & Saklar Mode Pro Unlimited (`OwnerCreditGrantCard.svelte`):**
   - Pilih owner (dropdown searchable dari `Daftar Owner`), masukkan `amountUsd`, `expiresDays`, dan `reason` wajib -> `POST /api/admin/billing/grant-credit`.
   - Aktif/nonaktifkan mode **Pro Unlimited** per owner -> `PUT /api/admin/billing/pro-mode` ([053_fn_admin_set_pro_unlimited.sql](../../../../../apps/api/src/db/migrations/053_fn_admin_set_pro_unlimited.sql)).
3. **Monitor Transaksi & Rekonsiliasi Midtrans (`MidtransTransactionsCard.svelte`):**
   - Menampilkan `payment_history` seluruh transaksi platform (order ID, nama usaha, jenis `subscription` / `topup`, nominal IDR, ekuivalen USD, status `pending` / `paid` / `expired` / `failed`, waktu bayar).
   - Tombol **Sinkron Status Midtrans** pada order berstatus `pending` bila webhook Midtrans sempat tertunda.
4. **Status FX Oracle USD/IDR (`FxAndPlansSummaryCard.svelte`):**
   - Menampilkan kurs terbaru USD/IDR dari Redis/DB cache beserta waktu sinkronisasi terakhir dan buffer kurs.

---

## 2. Fitur Backend (`apps/api`)

### Endpoint yang Sudah Ada ([admin.ts](../../../../../apps/api/src/routes/admin.ts))
- `POST /api/admin/billing/grant-credit` ([admin-billing.controller.ts](../../../../../apps/api/src/modules/billing/controllers/admin-billing.controller.ts))
- `GET /api/admin/billing/free-policies`
- `PUT /api/admin/billing/free-policies`
- `PUT /api/admin/billing/pro-mode`

### Tambahan Backend yang Dibutuhkan
```text
apps/api/src/modules/billing/
├── actions/
│   └── admin-list-payments.action.ts           # Daftar payment_history lintas tenant (metadata saja) untuk meseid_admin_ctx
└── controllers/
    ├── admin-list-payments.controller.ts       # GET /api/admin/billing/payments
    └── admin-reconcile-payment.controller.ts   # POST /api/admin/billing/payments/:orderId/reconcile (reuse reconcilePendingOrderAction)
```
- Ditambah `GET /api/admin/billing/fx-status` untuk mengembalikan snapshot kurs USD/IDR aktif, sumber oracle, `FX_BUFFER_PCT`, dan timestamp update.
