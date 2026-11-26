# Blueprint Kanal Admin 1: Ringkasan (`ringkasan`)

Kanal default saat Admin masuk ke `/dashboard-admin`. Menyajikan denyut kesehatan operasional platform secara *real-time* tanpa membuka data privat milik tenant.

---

## 1. Fitur Frontend (`apps/web/src/panels/admin/ringkasan/`)

### Struktur Berkas
```text
apps/web/src/panels/admin/ringkasan/
├── implementasi.md
├── ringkasan.types.ts
├── ringkasan-api.service.ts
├── RingkasanRoot.svelte
└── components/
    ├── RingkasanHeader.svelte          # Judul, timestamp sync terakhir, tombol Muat Ulang
    ├── AdminKpiGrid.svelte             # 4 kartu KPI utama (Owner, Kanal, Token/Biaya AI, Alert & Error 24j)
    ├── SystemServicesCard.svelte       # Status live API, Bot Gateway WA/TG, Postgres, Redis, FX Oracle, AI Sync
    └── RevenueAndHealthGrid.svelte     # Ringkasan pembayaran Midtrans bulan ini & grafik komponen error 24 jam
```

### Fitur & Interaksi UI
1. **4 Kartu KPI Utama (`AdminKpiGrid.svelte`):**
   - **Total Owner & Paket:** Total tenant aktif vs `suspended`, disertai breakdown `Gratis`, `Pro Saldo`, dan `Pro Unlimited`.
   - **Kesehatan Kanal Bot:** Jumlah koneksi WhatsApp & Telegram yang `connected` vs `disconnected`/`error`.
   - **Beban & Biaya AI Hari Ini:** Total request AI hari ini, total token, estimasi biaya platform (USD & ekuivalen IDR live).
   - **Insiden & Alert:** Jumlah `alerts` berstatus `open` dan total entri `error`/`fatal` 24 jam terakhir dari `v_admin_system_health`.
2. **Kartu Status Infrastruktur & Oracle (`SystemServicesCard.svelte`):**
   - Menampilkan status `healthy`/`degraded` layanan internal + kurs `USD/IDR` terkini dari FX Oracle dan waktu terakhir sinkronisasi katalog AI.
3. **Navigasi Cepat (Quick Jump):**
   - Klik kartu Alert langsung berpindah ke tab `log-error`; klik kartu Owner berpindah ke `daftar-owner`.

---

## 2. Fitur Backend (`apps/api/src/modules/admin/`)

### Kondisi Saat Ini vs Target
- **Saat ini:** `GET /api/admin/overview` di [admin.controller.ts](../../../../../apps/api/src/modules/admin/admin.controller.ts) hanya mengembalikan `{ stats: { users, owners } }`.
- **Target Pengembangan (tetap menjaga backward compatibility `stats.users` & `stats.owners`):**

### Struktur Berkas Backend
```text
apps/api/src/modules/admin/
├── actions/
│   ├── get-admin-overview-metrics.action.ts   # Agregat KPI dari v_admin_owners, v_admin_system_health, token_usage_logs, payment_history
│   └── get-admin-services-health.action.ts    # Cek koneksi Postgres, Redis, FX Oracle, & Bot Gateway /health
└── controllers/
    └── get-admin-overview.controller.ts       # Controller GET /api/admin/overview
```

### Kontrak API & Keamanan RLS
- **Endpoint:** `GET /api/admin/overview` (dilindungi `requireAdmin`).
- **Payload Respon:**
  - `stats`: `{ users, owners, activeOwners, suspendedOwners, freeOwners, proSaldoOwners, proUnlimitedOwners }`
  - `channels`: `{ whatsappConnected, whatsappTotal, telegramConnected, telegramTotal }`
  - `aiToday`: `{ requestsCount, totalTokens, estimatedCostUsd, fxRateIdr }`
  - `revenueMonth`: `{ paidOrdersCount, grossIdr }` *(agregat `payment_history` status `'paid'` bulan berjalan)*
  - `health`: `{ openAlertsCount, criticalAlertsCount, errors24hByComponent[] }`
  - `services`: `{ database, redis, botGateway, lastFxSyncAt, lastAiCatalogSyncAt }`
- **Audit & Isolasi:** Menggunakan view & tabel terotorisasi `meseid_admin_ctx` ([016_admin_views.sql](../../../../../apps/api/src/db/migrations/016_admin_views.sql)), mencatat `logAdminOverviewAccessed()`.
