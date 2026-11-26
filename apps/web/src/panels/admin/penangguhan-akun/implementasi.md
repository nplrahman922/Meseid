# Blueprint Kanal Admin 7: Penangguhan Akun & Audit Trail (`penangguhan-akun`)

Pusat tata kelola keamanan tenant untuk menangguhkan akun (*suspend*) yang melanggar syarat layanan atau mengaktifkan kembali (*unsuspend*), serta meninjau rekam jejak aksi Admin yang bersifat *append-only*.

---

## 1. Fitur Frontend (`apps/web/src/panels/admin/penangguhan-akun/`)

### Struktur Berkas
```text
apps/web/src/panels/admin/penangguhan-akun/
├── implementasi.md
├── penangguhan-akun.types.ts
├── penangguhan-akun-api.service.ts
├── PenangguhanAkunRoot.svelte
└── components/
    ├── SuspendOwnerFormCard.svelte     # Pilih Owner aktif + isi alasan wajib -> konfirmasi modal Suspend
    ├── SuspendedOwnersListCard.svelte  # Daftar tenant berstatus 'suspended', alasan penangguhan, tombol Aktifkan Kembali
    └── AdminAuditLogTableCard.svelte   # Tabel riwayat append-only dari admin_audit_log dengan filter aksi/admin
```

### Fitur & Interaksi UI
1. **Eksekusi Penangguhan Akun (`SuspendOwnerFormCard.svelte`):**
   - Memilih owner berstatus `active`, mengisi **Alasan Penangguhan (wajib minimal 10 karakter)**, serta dialog konfirmasi eksplisit (menunjukkan bahwa login OAuth Owner akan ditolak `403 ACCOUNT_SUSPENDED` dan bot WA/Telegram langsung diputus).
2. **Daftar Akun Ditangguhkan & Reaktivasi (`SuspendedOwnersListCard.svelte`):**
   - Menampilkan seluruh owner dengan `status = 'suspended'`, `suspended_reason`, tanggal penangguhan, serta tombol **Aktifkan Kembali (Unsuspend)** disertai form catatan alasan pemulihan.
3. **Audit Trail Admin (`AdminAuditLogTableCard.svelte`):**
   - Menampilkan histori `admin_audit_log` secara kronologis (`action`, `admin_email`, `target_owner_id` / `business_name`, `reason`, `metadata`, `created_at`) yang **tidak dapat diubah ataupun dihapus** dari UI.

---

## 2. Fitur Backend (`apps/api`)

### Fondasi DB yang Sudah Ada
- `fn_suspend_owner(p_owner_id, p_reason)` dan tabel append-only `admin_audit_log` (dilindungi trigger `trigger_prevent_admin_audit_log_mutation`) di [015_ops_admin.sql](../../../../../apps/api/src/db/migrations/015_ops_admin.sql#L26-L171).
- Penolakan login & akses owner yang ditangguhkan sudah diuji pada `auth_profile.test.ts` (`403 ACCOUNT_SUSPENDED`).

### Tambahan Backend yang Dibutuhkan
1. **Migrasi Fungsi `fn_unsuspend_owner(p_owner_id uuid, p_reason text)`:**
   - Fungsi `SECURITY DEFINER` setara `fn_suspend_owner` khusus `meseid_admin_ctx`: mengubah `owners.status = 'active'`, membersihkan `suspended_reason = NULL`, dan menulis event `'UNSUSPEND_OWNER'` ke `admin_audit_log`.
2. **Pemutusan Sesi Bot Real-Time saat Suspend:**
   - Saat controller suspend memanggil `fn_suspend_owner`, backend turut memutus sesi WhatsApp (`disconnectWhatsappSession`) dan Telegram (`stopTelegramBot`) tenant tersebut (dapat menggunakan kembali `cleanup-owner-artifacts` helper atau `disconnectWhatsappAction` / `disconnectTelegramAction`) agar bot langsung berhenti merespons.

### Struktur Berkas Backend
```text
apps/api/src/modules/admin/governance/
├── governance.types.ts
├── actions/
│   ├── suspend-owner.action.ts         # Panggil fn_suspend_owner + disconnect bot WA/TG aktif
│   ├── unsuspend-owner.action.ts       # Panggil fn_unsuspend_owner
│   └── list-admin-audit-logs.action.ts # Query admin_audit_log + join metadata email admin & nama bisnis owner
└── controllers/
    ├── suspend-owner.controller.ts     # POST /api/admin/owners/:ownerId/suspend
    ├── unsuspend-owner.controller.ts   # POST /api/admin/owners/:ownerId/unsuspend
    └── list-admin-audit-logs.controller.ts # GET /api/admin/audit-logs
```

### Kontrak API
- `POST /api/admin/owners/:ownerId/suspend` (`{ reason: string }`)
- `POST /api/admin/owners/:ownerId/unsuspend` (`{ reason: string }`)
- `GET /api/admin/audit-logs?action=&limit=50&page=1`
