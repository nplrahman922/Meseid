# Cetak Biru Arsitektur Dashboard Admin Meseid (`System Admin`)

Dokumen induk ini merancang ulang keseluruhan **Dashboard Admin** Meseid agar terstruktur per kanal secara modular di bawah `apps/web/src/panels/admin/`, selaras dengan aturan arsitektur [AGENTS.md](../../../../AGENTS.md).

---

## 1. Prinsip Arsitektur & Keamanan Mutlak

1. **Zero-Knowledge / Metadata-Only Boundary (`meseid_admin_ctx`):**
   - Selaras dengan pernyataan privasi pada halaman Pengaturan Owner (*"Admin tidak dapat membaca chat Anda"*), peran `meseid_admin_ctx` **dilarang keras** membaca isi percakapan (`conversation_messages`), dokumen KB (`knowledge_base`), isi jurnal keuangan (`jurnal_umum` / `jurnal_baris`), agenda pribadi (`schedules`), ataupun isi dokumen tenant (`documents`).
   - Seluruh API Admin wajib berada di bawah middleware `requireAdmin` ([admin.ts](../../../../apps/api/src/routes/admin.ts)) dan menjalankan query melalui `runAdminTx` (`withAdminContext`).
2. **Enkripsi Rahasia API AI (`AES-256-GCM`):**
   - Kredensial pihak ketiga yang didaftarkan Admin (OpenAI, Hugging Face, OpenRouter, Groq, dll.) disimpan terenkripsi menggunakan `encryptBytes` / `decryptBytes` pada tabel `ai_providers` dan **tidak pernah** dikirim utuh kembali ke UI Admin (hanya masking hint seperti `sk-proj-••••8f1a`).
3. **Audit Trail Wajib (`admin_audit_log`):**
   - Setiap aksi mutasi Admin (*suspend/unsuspend*, grant kredit USD, ubah mode Pro Unlimited, ubah kebijakan kuota Free, tambah/ubah provider atau preset model AI, toggle moderasi global) **wajib** menyisipkan baris ke tabel append-only `admin_audit_log` beserta `reason` ([015_ops_admin.sql](../../../../apps/api/src/db/migrations/015_ops_admin.sql)).
4. **Standar Modularitas Kode (`AGENTS.md`):**
   - **Backend (`apps/api`):** Prinsip **"1 Berkas = 1 Fungsi Operasi"** (`actions/`, `controllers/`, `helpers/`, `*.types.ts`), batas ideal 30–150 baris dan batas keras mutlak `< 400` baris.
   - **Frontend (`apps/web`):** Svelte 5 Runes (`$state`, `$derived`, `$effect` + `untrack` bila perlu), komponen dipecah per tanggung jawab di dalam subfolder masing-masing kanal, batas `< 400` baris per file.

---

## 2. Daftar Kanal Dashboard Admin & Dokumen Spesifikasinya

| No | ID Tab Sidebar | Nama Kanal | Fokus Utama (Frontend & Backend) | Dokumen Blueprint |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `ringkasan` | **Ringkasan** | KPI sistem live, status layanan (API/Bot/PG/Redis/FX/Sync AI), error 24 jam, & agregat pendapatan Midtrans | [ringkasan/implementasi.md](./ringkasan/implementasi.md) |
| 2 | `daftar-owner` | **Daftar Owner** | Direktori tenant berbasis `v_admin_owners`, filter paket/status, drawer detail wallet/kanal metadata, & aksi cepat | [daftar-owner/implementasi.md](./daftar-owner/implementasi.md) |
| 3 | `token-biaya` | **Token & Biaya** | Telemetri token `v_admin_token_usage`, grafik biaya riil vs kredit USD, rincian per model/provider, & top pemakai | [token-biaya/implementasi.md](./token-biaya/implementasi.md) |
| 4 | `provider-model-ai` | **Provider & Model AI** | Multi-platform API key (OpenAI, Hugging Face, OpenRouter, Groq, Vercel AI, Custom), uji koneksi, & CRUD preset model **Gratis / Pro** + tuning parameter token (`max_tokens`, `max_input_tokens`, `temperature`) | [provider-model-ai/implementasi.md](./provider-model-ai/implementasi.md) |
| 5 | `kuota-paket` | **Kuota & Paket** | Kebijakan kuota Gratis & Promo Unlimited (`free_quota_policies`), grant kredit USD, toggle `Pro Unlimited`, & monitor/rekonsiliasi Midtrans + FX Oracle | [kuota-paket/implementasi.md](./kuota-paket/implementasi.md) |
| 6 | `log-error` | **Log Error & Alert** | Pengelolaan `alerts` (open/ack/resolved), viewer `system_logs` & `v_admin_system_health`, purge log, reset sesi bot stale, & UI kamus moderasi global (`moderation_lexicons`) | [log-error/implementasi.md](./log-error/implementasi.md) |
| 7 | `penangguhan-akun` | **Penangguhan Akun** | Suspend & aktivasi ulang akun Owner (`fn_suspend_owner` + auto-disconnect bot WA/TG), serta viewer `admin_audit_log` | [penangguhan-akun/implementasi.md](./penangguhan-akun/implementasi.md) |

---

## 3. Urutan Implementasi Bertahap yang Disarankan

1. **Fase 1 (Fondasi & Manajemen AI + Billing):**
   - `ringkasan`, `daftar-owner`, `kuota-paket` (menyambungkan endpoint billing Admin yang sudah tersedia di [admin.ts](../../../../apps/api/src/routes/admin.ts)), serta migrasi & modul `provider-model-ai`.
2. **Fase 2 (Telemetri & Observabilitas):**
   - `token-biaya` (grafik & rincian per provider/model) dan `log-error` (alerts, logs, kamus moderasi global).
3. **Fase 3 (Tata Kelola & Rekonsiliasi):**
   - `penangguhan-akun` (`suspend`/`unsuspend` + audit trail) serta fitur rekonsiliasi manual Midtrans di `kuota-paket`.
