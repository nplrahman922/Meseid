# Blueprint Kanal Admin 2: Daftar Owner (`daftar-owner`)

Pusat manajemen direktori seluruh pemilik usaha (tenant) di platform secara *metadata-only*. Memungkinkan Admin memeriksa kesehatan langganan, kanal koneksi, dan saldo kredit AI tiap tenant serta melakukan bantuan cepat.

---

## 1. Fitur Frontend (`apps/web/src/panels/admin/daftar-owner/`)

### Struktur Berkas
```text
apps/web/src/panels/admin/daftar-owner/
├── implementasi.md
├── daftar-owner.types.ts
├── daftar-owner-api.service.ts
├── DaftarOwnerRoot.svelte
└── components/
    ├── OwnerFilterBar.svelte           # Pencarian nama/domain bisnis, filter status (active/suspended) & paket (gratis/pro/unlimited)
    ├── OwnersMetadataTable.svelte      # Tabel paginasi tenant berbasis v_admin_owners
    └── OwnerDetailDrawer.svelte        # Panel geser kanan detail metadata tenant + aksi cepat Grant Credit & Toggle Pro Unlimited
```

### Fitur & Interaksi UI
1. **Tabel Direktori Tenant (`OwnersMetadataTable.svelte`):**
   - Kolom: *Nama Bisnis & Jenis*, *Timezone*, *Status Akun* (`Aktif` / `Ditangguhkan`), *Paket & Mode* (`Gratis`, `Pro Saldo`, `Pro Unlimited`), *Jumlah Kanal Terhubung*, *Saldo Kredit AI USD*, dan *Tanggal Daftar*.
   - Pencarian instan, filter dropdown paket/status, serta paginasi (server-side).
2. **Drawer Detail Tenant (`OwnerDetailDrawer.svelte`):**
   - Menampilkan identitas metadata (tanpa isi chat/KB/keuangan): ID tenant, `email` user owner (hanya kolom metadata login), status onboarding, daftar status koneksi kanal (`whatsapp` / `telegram`: `connected` / `disconnected`, tanpa nomor/isi pesan pelanggan), status sinkronisasi Google Calendar (`connected`/`error`), saldo dompet AI (`included` vs `topup`), serta 10 transaksi pembayaran Midtrans terakhir milik tenant.
   - **Aksi Cepat Admin di Dalam Drawer:**
     - **Tambah Kredit AI ($ USD)** (memanggil dialog input nominal & alasan -> `POST /api/admin/billing/grant-credit`).
     - **Aktifkan / Matikan Mode Pro Unlimited** (memanggil `PUT /api/admin/billing/pro-mode`).
     - **Tautan ke Tab Penangguhan** bila tenant melanggar ketentuan.

---

## 2. Fitur Backend (`apps/api/src/modules/admin/`)

### Kebutuhan Database (Migration / View Extension)
- `v_admin_owners` ([016_admin_views.sql](../../../../../apps/api/src/db/migrations/016_admin_views.sql)) sudah menyediakan `owner_id`, `business_name`, `business_type`, `timezone`, `owner_status`, `suspended_reason`, `owner_created_at`, `subscription_status`, `plan_name`, dan `total_channels`.
- Pastikan `meseid_admin_ctx` memiliki izin `SELECT` kolom metadata non-sensitif pada `credit_wallets` (`owner_id`, `included_remaining_usd`, `topup_balance_usd`, `pro_is_unlimited`, `updated_at`), `payment_history`, serta `users` (`id`, `email`, `status`) atau melalui `SECURITY DEFINER` view/function teraudit.

### Struktur Berkas Backend
```text
apps/api/src/modules/admin/
├── actions/
│   ├── list-admin-owners.action.ts     # Paginasi, pencarian & filter v_admin_owners + join saldo credit_wallets
│   └── get-admin-owner-detail.action.ts # Detail metadata 1 owner (wallet, channel_connections status, google_connections status, payment_history)
└── controllers/
    ├── list-admin-owners.controller.ts
    └── get-admin-owner-detail.controller.ts
```

### Kontrak API
- `GET /api/admin/owners?search=&status=&plan=&page=1&limit=20`
- `GET /api/admin/owners/:ownerId`
- Seluruh aksi mutasi dari drawer (`grant-credit`, `pro-mode`) memanggil endpoint billing Admin yang sudah ada di [admin.ts](../../../../../apps/api/src/routes/admin.ts#L30-L63) dan otomatis menulis ke `admin_audit_log`.
