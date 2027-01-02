# Sub-Plan 1 — Database Schema, RLS, & Domain API (`sub-personas`)

> Bagian dari [00-master-roadmap.md](./00-master-roadmap.md)
> Branch target: `feat/sub-persona-schema-and-api`

---

## 1. Tujuan Fase 1
Menyiapkan fondasi data yang bersih, terisolasi RLS per `owner_id`, *backward-compatible* 100%, serta seluruh endpoint REST API CRUD + *Tree Payload* yang dibutuhkan oleh Runtime Chat (Fase 2) dan UI Pohon Faktor (Fase 3).

---

## 2. Migrasi SQL (`apps/api/src/db/schema/migrations/007_sub_personas.sql`)

### 2.1 Tabel Baru: `sub_personas`
Menyimpan profil sub-persona terstruktur (bukan string regex seperti kolom lama di `bot_configs`).

| Kolom | Tipe & Constraint | Keterangan |
| :--- | :--- | :--- |
| `id` | `uuid PRIMARY KEY DEFAULT gen_random_uuid()` | ID unik sub-persona |
| `owner_id` | `uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE` | Kunci isolasi multi-tenant |
| `parent_persona` | `text NOT NULL CHECK (parent_persona IN ('assistant', 'admin'))` | Induk mutlak (Owner vs Admin Toko) |
| `parent_sub_persona_id` | `uuid NULL REFERENCES sub_personas(id) ON DELETE SET NULL` | Siap untuk ekstensi sub-cabang di masa depan (MVP: `NULL`) |
| `name` | `text NOT NULL` | Nama tampil di pohon (mis. "Grup Para Admin", "Reseller VIP") |
| `description` | `text NULL` | Ringkasan fungsi cabang |
| `bot_name_override` | `text NULL` | Jika `NULL`, warisi nama bot induk |
| `speaking_styles` | `jsonb NOT NULL DEFAULT '[]'::jsonb` | Array gaya bicara (kosong = warisi induk) |
| `custom_rules` | `jsonb NOT NULL DEFAULT '[]'::jsonb` | Array aturan khusus sub-persona |
| `compiled_persona_prompt` | `text NULL` | Cache teks prompt terkompilasi agar ringan dibaca runtime |
| `language_override` | `text NULL` | `NULL` = warisi induk; atau `'auto'` / bahasa spesifik |
| `kb_inheritance_mode` | `text NOT NULL DEFAULT 'inherit_plus_custom' CHECK (... IN ('inherit_plus_custom', 'custom_only'))` | Gabung KB induk vs Mandiri |
| `override_multi_bubble` | `boolean NULL` | `NULL` = warisi induk; `true`/`false` = override |
| `override_operating_hours` | `boolean NULL` | `NULL` = warisi induk; `false` = bypass jam tutup (24/7) |
| `override_finance_mcp` | `boolean NULL` | Khusus `assistant`: default `false` untuk sub-persona baru (fail-closed); selalu dipaksa `false` jika `admin` |
| `override_booking` | `boolean NULL` | `NULL` = warisi induk; `true`/`false` = override status booking |
| `override_followup` | `boolean NULL` | `NULL` = warisi induk; `false` = kecualikan dari AI Proactive Follow-Up |
| `override_moderation` | `boolean NULL` | `NULL` = warisi induk; `true`/`false` = override moderasi |
| `scope_mode` | `text NOT NULL DEFAULT 'inherit' CHECK (... IN ('inherit', 'business_only', 'flexible_general'))` | Mengatur kelonggaran topik non-toko di Guardrail |
| `is_active` | `boolean NOT NULL DEFAULT true` | Nonaktifkan sementara tanpa hapus data |
| `sort_order` | `integer NOT NULL DEFAULT 0` | Urutan tampil cabang di pohon faktor |
| `created_at` / `updated_at` | `timestamptz NOT NULL DEFAULT now()` | Audit waktu |

Constraint tambahan:
- `CONSTRAINT uq_sub_personas_owner_parent_name UNIQUE (owner_id, parent_persona, name)`
- `CONSTRAINT chk_sub_personas_admin_no_finance CHECK (parent_persona = 'assistant' OR COALESCE(override_finance_mcp, false) = false)`

### 2.2 Tabel Relasi Baru: `sub_persona_kb_links` & `sub_persona_sheet_links`
Memisahkan tabel link agar Foreign Key ke `knowledge_base(id)` dan `kb_sheet_sources(id)` tetap kuat (`ON DELETE CASCADE`) tanpa polimorfisme longgar:
- `sub_persona_kb_links`: `(id, owner_id, sub_persona_id REFERENCES sub_personas(id) ON DELETE CASCADE, kb_id REFERENCES knowledge_base(id) ON DELETE CASCADE, created_at)` + `UNIQUE (sub_persona_id, kb_id)`.
- `sub_persona_sheet_links`: `(id, owner_id, sub_persona_id REFERENCES sub_personas(id) ON DELETE CASCADE, sheet_source_id REFERENCES kb_sheet_sources(id) ON DELETE CASCADE, created_at)` + `UNIQUE (sub_persona_id, sheet_source_id)`.

### 2.3 Ekspansi Kolom Backward-Compatible pada Tabel Eksisting
1. `knowledge_base`:
   - `ADD COLUMN IF NOT EXISTS visibility_scope text NOT NULL DEFAULT 'root' CHECK (visibility_scope IN ('root', 'sub_persona_only'))`
2. `kb_sheet_sources`:
   - `ADD COLUMN IF NOT EXISTS visibility_scope text NOT NULL DEFAULT 'root' CHECK (visibility_scope IN ('root', 'sub_persona_only'))`
3. `channel_access_rules`:
   - `ADD COLUMN IF NOT EXISTS sub_persona_id uuid NULL REFERENCES sub_personas(id) ON DELETE SET NULL`
   - `CREATE INDEX IF NOT EXISTS idx_channel_access_sub_persona ON channel_access_rules (owner_id, sub_persona_id) WHERE sub_persona_id IS NOT NULL`

### 2.4 Keamanan RLS & Grants
Terapkan pola standar yang sama seperti [005_proactive_followup.sql](../../../../apps/api/src/db/schema/migrations/005_proactive_followup.sql) untuk ketiga tabel baru (`sub_personas`, `sub_persona_kb_links`, `sub_persona_sheet_links`):
- `CALL util_apply_tenant_defaults(...);`
- `CALL util_create_owner_policy(...);`
- `REVOKE ALL ... FROM PUBLIC;`
- `GRANT SELECT, INSERT, UPDATE, DELETE ... TO meseid_owner_ctx, meseid_system_ctx;`
- Policy `system_ctx_*` untuk akses pipeline sistem (`meseid_system_ctx`).

---

## 3. Struktur Modul Backend (Patuh SRP & Batas <= 150 Baris/File)

Buat folder baru `apps/api/src/modules/owner/personalisasi/sub-personas/`:

```text
apps/api/src/modules/owner/personalisasi/sub-personas/
├── sub-persona.types.ts
├── sub-persona.schemas.ts
├── sub-persona.routes.ts                 # Elysia sub-router (dipasang 1 baris di routes/owner.ts)
├── helpers/
│   ├── sub-persona-prompt.compiler.ts    # Kompilasi speaking_styles + custom_rules + description
│   ├── sub-persona-quota.guard.ts        # Cek batas Free vs Pro (terisolasi agar mudah disesuaikan)
│   └── factor-tree.assembler.ts          # Rakit payload pohon faktor 2 induk -> sub-persona -> daun
├── actions/
│   ├── list-sub-personas.action.ts
│   ├── get-persona-factor-tree.action.ts
│   ├── create-sub-persona.action.ts
│   ├── update-sub-persona.action.ts
│   ├── delete-sub-persona.action.ts
│   ├── sync-sub-persona-kb.action.ts     # Validasi anti is_internal untuk parent_persona='admin'
│   └── assign-targets-to-sub-persona.action.ts  # Sinkronkan persona_mode + proteksi kontak owner
└── controllers/
    ├── get-persona-factor-tree.controller.ts
    ├── list-sub-personas.controller.ts
    ├── create-sub-persona.controller.ts
    ├── update-sub-persona.controller.ts
    ├── delete-sub-persona.controller.ts
    ├── sync-sub-persona-kb.controller.ts
    └── assign-targets-to-sub-persona.controller.ts
```

### Kontrak Endpoint REST (`/api/owner/personalisasi/sub-personas`)
| Method & Path | Fungsi |
| :--- | :--- |
| `GET /tree` | Mengembalikan payload **Pohon Faktor** lengkap: metadata bisnis, 2 node induk (`assistant`, `admin`), daftar sub-persona beserta jumlah KB/Sheet & anggota, serta daftar kontak/grup `unassigned` ("Langsung ikut Induk") |
| `GET /` | Daftar semua sub-persona milik owner (mendukung filter `?parent_persona=assistant\|admin`) |
| `POST /` | Buat sub-persona baru (validasi nama unik per induk, cek kuota tier, kompilasi prompt) |
| `PUT /:id` | Ubah profil, gaya bicara, aturan, mode KB, saklar override, atau urutan |
| `DELETE /:id` | Hapus sub-persona (otomatis `SET NULL` pada `channel_access_rules` sehingga nomor/grup kembali aman ke induknya) |
| `PUT /:id/kb` | Sinkronkan daftar `kb_ids` dan `sheet_source_ids` yang ditautkan ke sub-persona (tolak `is_internal = true` bila `parent_persona === 'admin'`) |
| `PUT /:id/targets` | Assign atau lepas `access_rule_ids` ke/dari sub-persona (juga mendukung `sub_persona_id = null` untuk mengembalikan ke induk) |

---

## 4. Pembaruan Ringan di Modul Eksisting

1. **[owner.ts](../../../../apps/api/src/routes/owner.ts)** (saat ini 393 baris — jaga <= 400 baris!):
   - Hanya tambahkan import & `.use(subPersonaRoutes)` (net +2 baris).
2. **Modul KB (`apps/api/src/modules/owner/kb/` & `kb/sheets/`):**
   - `list-kb.action.ts` & `list-kb-sheets.action.ts`: ikut kembalikan `visibility_scope` dan array `assigned_sub_persona_ids`.
   - `create-kb.action.ts`, `update-kb.action.ts`, `create-kb-sheet.action.ts`, `update-kb-sheet.action.ts`: dukung parameter opsional `visibility_scope` dan `sub_persona_ids` (dengan validasi `is_internal` vs `parent_persona`).
3. **Modul Kanal (`apps/api/src/modules/owner/kanal/`):**
   - `list-access-rules.action.ts`: LEFT JOIN `sub_personas` untuk mengembalikan `sub_persona_id` dan `sub_persona_name`.
   - `upsert-access-rule.action.ts`: terima `sub_persona_id?: string | null`; bila diisi, otomatis pastikan `persona_mode` selaras dengan `sub_personas.parent_persona` (dan tolak jika mencoba memindah kontak utama owner ke cabang `admin`).
4. **Realtime Invalidation (`modules/realtime`):**
   - Publish event realtime domain `personalisasi` / `kanal` / `kb` saat mutasi sub-persona terjadi.

---

## 5. Kriteria Selesai Fase 1
- Migrasi `007_sub_personas.sql` lulus idempotent (`CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`).
- Seluruh unit test schema, RLS isolation, anti-escalation `is_internal` / `finance_mcp`, dan proteksi kontak owner hijau.
- Tidak ada berkas yang melewati batas 400 baris.
