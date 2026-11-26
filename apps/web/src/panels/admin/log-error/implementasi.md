# Blueprint Kanal Admin 6: Log Error & Alert (`log-error`)

Pusat observabilitas insiden operasional, pembersihan log, manajemen sesi bot bermasalah, serta pengelolaan **Kamus Moderasi Global (`moderation_lexicons`)** agar Admin dapat memperbarui filter keamanan tanpa deploy ulang aplikasi.

---

## 1. Fitur Frontend (`apps/web/src/panels/admin/log-error/`)

### Struktur Berkas
```text
apps/web/src/panels/admin/log-error/
├── implementasi.md
├── log-error.types.ts
├── log-error-api.service.ts
├── LogErrorRoot.svelte
└── components/
    ├── AlertsManagementCard.svelte     # Daftar insiden dari tabel `alerts` + ubah status open -> acknowledged -> resolved
    ├── SystemHealthTableCard.svelte    # Ringkasan 24j `v_admin_system_health` & log error terbaru dari `system_logs` + filter
    ├── BotSessionsHealthCard.svelte    # Status koneksi kanal WA/TG bermasalah + aksi putus/reset sesi stale
    └── ModerationLexiconsCard.svelte   # CRUD Kamus Moderasi Global (terhubung ke endpoint /api/admin/moderation/lexicons)
```

### Fitur & Interaksi UI
1. **Manajemen Alert Operasional (`AlertsManagementCard.svelte`):**
   - Filter berdasarkan `severity` (`critical`, `high`, `medium`, `low`) dan `status` (`open`, `acknowledged`, `resolved`).
   - Tombol aksi cepat **Acknowledge** dan **Resolve** untuk menandai progres penanganan insiden.
2. **Viewer `system_logs` & Kesehatan Komponen (`SystemHealthTableCard.svelte`):**
   - Menampilkan ringkasan error 24 jam dari `v_admin_system_health` per komponen (mis. `GOOGLE-CALENDAR-AUTH`, `AI-GATEWAY-CLIENT`, `WHATSAPP-BOT`) + daftar log `warn`/`error`/`fatal` terbaru lengkap dengan metadata JSON non-PII.
   - Tombol **Bersihkan Log Lama** (menjalankan `CALL sp_purge_old_logs(30)` secara aman dengan konfirmasi Admin).
3. **Kesehatan Koneksi Kanal Bot (`BotSessionsHealthCard.svelte`):**
   - Menyorot tenant yang kanal WA/TG atau `google_connections`-nya berstatus `error` / gagal dekripsi berulang, disertai tombol **Reset Status Error / Putus Sesi Stale**.
4. **Pengelola Kamus Moderasi Global (`ModerationLexiconsCard.svelte`):**
   - Menghubungkan UI ke endpoint moderasi Admin yang **sudah tersedia** di [admin.ts](../../../../../apps/api/src/routes/admin.ts#L26-L29):
     - Tabel kata/pola regex (`term`, `normalized_term`, `category`, `severity`, `is_active`).
     - Form tambah/edit istilah baru (`POST /api/admin/moderation/lexicons`).
     - Saklar aktif/nonaktif (`PATCH /api/admin/moderation/lexicons/:id/toggle`) & tombol hapus (`DELETE /api/admin/moderation/lexicons/:id`).

---

## 2. Fitur Backend (`apps/api`)

### Fondasi DB & Endpoint yang Sudah Ada
- Tabel `system_logs`, `alerts`, view `v_admin_system_health`, dan prosedur `sp_purge_old_logs(p_retention_days)` ([015_ops_admin.sql](../../../../../apps/api/src/db/migrations/015_ops_admin.sql), [016_admin_views.sql](../../../../../apps/api/src/db/migrations/016_admin_views.sql)).
- Kamus moderasi global sudah lengkap: `listModerationLexiconsController`, `upsertModerationLexiconController`, `toggleModerationLexiconController`, `deleteModerationLexiconController` ([admin.ts](../../../../../apps/api/src/routes/admin.ts#L26-L29)).

### Tambahan Backend yang Dibutuhkan
```text
apps/api/src/modules/admin/ops/
├── actions/
│   ├── list-admin-alerts.action.ts
│   ├── update-admin-alert-status.action.ts   # Ubah status alert + catat di admin_audit_log
│   ├── list-system-logs.action.ts            # Filter level/component dari system_logs & v_admin_system_health
│   ├── purge-old-system-logs.action.ts       # Panggil sp_purge_old_logs(days) + audit log
│   └── reset-stale-channel-error.action.ts   # Putus sesi WA/TG error atau tandai token error
└── controllers/
    └── ... (1 controller per aksi)
```

### Kontrak API Tambahan
- `GET /api/admin/ops/alerts?status=&severity=`
- `PATCH /api/admin/ops/alerts/:id` (`{ status: 'acknowledged' | 'resolved' }`)
- `GET /api/admin/ops/logs?level=&component=&limit=100`
- `POST /api/admin/ops/logs/purge` (`{ retentionDays: 30 }`)
- `POST /api/admin/ops/channels/:ownerId/disconnect-stale`
