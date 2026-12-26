# Spesifikasi Kebutuhan Non-Fungsional (NFR) — Meseid

> **Dokumen:** `docs/specs/02-non-functional-requirements.md`  
> **Cakupan:** Keamanan, Privasi UU PDP, Performa, Reliabilitas, Keterpeliharaan, dan Observabilitas.

---

## 1. Keamanan & Isolasi Multi-Tenant (`NFR-SEC`)

| ID | Kebutuhan Non-Fungsional (EARS) | Target / Kriteria Verifikasi |
| :--- | :--- | :--- |
| `NFR-SEC-01` | `THE SYSTEM SHALL` menegakkan *PostgreSQL Row-Level Security (RLS)* pada seluruh tabel data tenant dengan 3 role terpisah (`meseid_owner_ctx`, `meseid_admin_ctx`, `meseid_system_ctx`) serta mengunci kolom `owner_id` agar *immutable*. | 0 kebocoran lintas tenant pada `tenancy_roles_rls.integration.test.ts` & `security_fixes_rls.integration.test.ts`. |
| `NFR-SEC-02` | `THE SYSTEM SHALL` mengenkripsi seluruh kredensial pihak ketiga (token OAuth Google, token Bot Telegram, API key provider AI) sebelum disimpan di PostgreSQL. | Tidak ada plaintext token di tabel `google_connections`, `channel_connections`, maupun `ai_providers`. |
| `NFR-SEC-03` | `THE SYSTEM SHALL` melindungi seluruh rute internal (`/api/internal/*`, `/api/chat/inbound`, dan Bot Gateway `/send`) menggunakan `x-internal-secret` dengan perbandingan *constant-time* (`verifyInternalSecret`), serta memvalidasi cookie sesi dengan proteksi anti-CSRF. | Permintaan tanpa/salah secret selalu dikembalikan `HTTP 401`; teruji di `security_hardening_pentest.unit.test.ts` & `session_tailscale_hardening.unit.test.ts`. |
| `NFR-SEC-04` | `IF` `NODE_ENV=production` dan variabel rahasia inti (`SESSION_SECRET`, `ENCRYPTION_KEY`, `INTERNAL_API_SECRET`) kosong, `< 32` karakter, atau memakai nilai default development, `THEN THE SYSTEM SHALL` menghentikan startup proses secara paksa (*fail-fast*). | Diverifikasi oleh guard startup di `apps/api/src/config/env.ts`. |
| `NFR-SEC-05` | `THE SYSTEM SHALL` menolak seluruh upaya pemanggilan fungsi tata kelola admin (`fn_suspend_owner`, `fn_unsuspend_owner`) oleh role `meseid_owner_ctx` serta melarang mutasi/penghapusan baris pada `admin_audit_log` dan `audit_log` (*append-only*). | Trigger `trigger_prevent_admin_audit_log_mutation` & `admin_kanal7_penangguhan_akun.integration.test.ts`. |
| `NFR-SEC-06` | `THE SYSTEM SHALL` memverifikasi signature SHA-512 pada setiap notifikasi webhook Midtrans dan membatasi isolasi hook rute `/api/billing` agar tidak membocorkan rute `/api/internal/*`. | Teruji di `usd_billing_and_tiers.integration.test.ts` & `billing_internal_route_isolation.integration.test.ts`. |

---

## 2. Privasi & Kepatuhan UU PDP (`NFR-PRIV`)

| ID | Kebutuhan Non-Fungsional (EARS) | Target / Kriteria Verifikasi |
| :--- | :--- | :--- |
| `NFR-PRIV-01` | `WHILE` persona aktif adalah `admin` (Pelanggan Umum), `THE SYSTEM SHALL` menyaring keluar seluruh entri `knowledge_base` berstatus `is_internal = true`, memblokir akses pembukuan/dokumen, serta menolak kebocoran data rahasia melalui Guardrail. | 100% penolakan di `ai_eval_matrix.unit.test.ts`, `assistant_fallback_guardrail.unit.test.ts`, & `BB-06.2`. |
| `NFR-PRIV-02` | `THE SYSTEM SHALL` membatasi seluruh tampilan Panel Admin (`/dashboard-admin`, Kanal 1–7) pada data operasional **metadata-only** tanpa pernah mengekspos teks chat pelanggan, isi KB privat, atau rincian transaksi jurnal owner. | Diverifikasi oleh `admin_kanal1_ringkasan`, `admin_kanal2_daftar_owner`, `admin_kanal3_token_biaya`, & `BB-14.1`. |
| `NFR-PRIV-03` | `WHEN` Owner meminta ekspor data pribadi (`GET /api/owner/account/export`), `THE SYSTEM SHALL` menghasilkan arsip `.zip` lengkap yang hanya berisi data milik tenant tersebut. | Diverifikasi oleh `pengaturan_profile_export_erasure.integration.test.ts` & `BB-13.2`. |
| `NFR-PRIV-04` | `WHEN` Owner mengonfirmasi penghapusan akun (`DELETE /api/owner/account`), `THE SYSTEM SHALL` memutus seluruh sesi kanal bot dan menghapus/menganonimkan data pribadi secara permanen melalui prosedur `delete_owner_data`. | Diverifikasi oleh `auth_rbac_profile_erasure.integration.test.ts`, `pengaturan_profile_export_erasure.integration.test.ts`, & `BB-13.3`. |

---

## 3. Performa & Proteksi Anti-Ban (`NFR-PERF`)

| ID | Kebutuhan Non-Fungsional (EARS) | Target / Kriteria Verifikasi |
| :--- | :--- | :--- |
| `NFR-PERF-01` | `THE SYSTEM SHALL` mengelompokkan pesan beruntun (*burst*) dari pengirim yang sama pada `ChatPacer` dengan jendela debounce default **15 detik** dan batas maksimal **20 detik** (terpisah antara DM dan Grup) guna mencegah spam & pemblokiran WhatsApp. | Teruji di `group_gateway.test.ts` & `quoted_formatter_and_pacer.unit.test.ts`. |
| `NFR-PERF-02` | `THE SYSTEM SHALL` mengeksekusi seluruh panggilan LLM (Generator, Guardrail, maupun Memory Distiller) di luar transaksi database PostgreSQL yang aktif sehingga koneksi pool tidak tertahan (*zero idle-in-transaction*). | Diverifikasi oleh `schedule_batch_and_memory_alignment.unit.test.ts`. |
| `NFR-PERF-03` | `THE SYSTEM SHALL` menerapkan *debounce* + *Redis distributed lock* pada sinkronisasi Google Sheets (*ripple sync*) dan anti-race guard pada worker pengingat jadwal agar tidak terjadi duplikasi pengiriman maupun konflik baris. | Teruji di `finance_ripple_resync_fase3.integration.test.ts` & `schedule_reminders_race_guard.unit.test.ts`. |
| `NFR-PERF-04` | `THE SYSTEM SHALL` membersihkan artefak reasoning AI (`<think>`, monolog CoT Inggris, markup DSML, JSON mentah) secara deterministik melalui `AiCotCleaner` dan *Circuit Breaker* sebelum balasan dikirim ke kanal pengguna. | Teruji di `circuit_breaker_cot.unit.test.ts` & `cot_cleaner_and_guardrail_static.unit.test.ts`. |

---

## 4. Reliabilitas & Ketahanan (*Resilience*) (`NFR-REL`)

| ID | Kebutuhan Non-Fungsional (EARS) | Target / Kriteria Verifikasi |
| :--- | :--- | :--- |
| `NFR-REL-01` | `WHEN` container `apps/bot` melakukan startup atau restart, `THE SYSTEM SHALL` memulihkan otomatis seluruh sesi WhatsApp (`owner_*` yang memiliki kredensial Redis/disk) dan bot Telegram berstatus `connected` dari PostgreSQL tanpa membuat sesi `"default"`. | Teruji di `session_restore.unit.test.ts` & `redis.auth.test.ts`. |
| `NFR-REL-02` | `WHEN` koneksi WhatsApp terputus sementara (408/515/440), `THE SYSTEM SHALL` menjalankan *single-flight reconnect* dengan *exponential backoff* dan *session watchdog*; jika terputus permanen (401/403), `THE SYSTEM SHALL` menghentikan loop dan menyinkronkan status `disconnected` ke API. | Teruji di `whatsapp_reconnect_resilience.test.ts` & `connection_lifecycle.test.ts`. |
| `NFR-REL-03` | `WHEN` file Google Sheets keuangan terhapus/dipindah ke *Trash*, `THE SYSTEM SHALL` mendeteksinya dan menyediakan mekanisme *self-healing resync* tanpa merusak buku besar PostgreSQL. | Teruji di `finance_sync_fase3.integration.test.ts` & `finance_ripple_resync_fase3.integration.test.ts`. |
| `NFR-REL-04` | `WHEN` penyedia kurs FX USD/IDR pertama gagal atau melaporkan lonjakan ekstrem `> 10%` tanpa konfirmasi penyedia lain, `THE SYSTEM SHALL` melakukan failover multi-provider atau menolak anomali dan mempertahankan kurs valid terakhir di database. | Teruji di `fx_rate_oracle.unit.test.ts`. |
| `NFR-REL-05` | `THE SYSTEM SHALL` menjaga konsistensi idempotensi pesan masuk pada `InboundRecorder` berdasarkan hash & `external_message_id` sehingga pesan duplikat dari webhook/gateway tidak diproses ulang. | Teruji di `modular_pipeline_facade.integration.test.ts`. |

---

## 5. Keterpeliharaan & Observabilitas (`NFR-MAINT` & `NFR-OBS`)

| ID | Kebutuhan Non-Fungsional (EARS) | Target / Kriteria Verifikasi |
| :--- | :--- | :--- |
| `NFR-MAINT-01` | `THE SYSTEM SHALL` menjaga panjang setiap berkas sumber produksi (`apps/api`, `apps/bot`, `apps/web`) maksimal **400 baris** dengan pemisahan SRP (1 file = 1 operasi). | Diverifikasi pada guard test `AGENTS.md` di backend & frontend. |
| `NFR-MAINT-02` | `THE SYSTEM SHALL` menyinkronkan dokumentasi skema ([database.md](../database.md), [erd.md](../erd.md)) dan spesifikasi ([traceability-matrix.md](./traceability-matrix.md)) secara otomatis melalui test CI (`docs_sync` & `spec_sync`). | 0 tabel/kolom/view/routine/trigger/FR yang tidak terdokumentasi. |
| `NFR-MAINT-03` | `THE SYSTEM SHALL` melarang penggunaan emoji atau simbol teks mentah sebagai ikon UI pada `apps/web` dan mewajibkan ikon SVG inline seragam. | Diverifikasi oleh hygiene guard di panel-panel `.ui.test.ts`. |
| `NFR-OBS-01` | `THE SYSTEM SHALL` menerapkan rotasi berkas log bulanan dengan batas retensi maksimal **10 berkas** pada `apps/api` dan `apps/bot`, serta meneruskan log error kritis ke tabel `system_logs` untuk dipantau Admin Kanal 6. | Teruji di `log_rotation.unit.test.ts` (API), `log_rotation.test.ts` (Bot), & `admin_kanal6_log_error.integration.test.ts`. |
