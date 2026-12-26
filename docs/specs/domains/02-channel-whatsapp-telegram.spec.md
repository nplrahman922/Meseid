# Spesifikasi Domain 02: Tautan Kanal WhatsApp & Telegram

> **Dokumen:** `docs/specs/domains/02-channel-whatsapp-telegram.spec.md`  
> **Cakupan Requirement:** `FR-03` (Kanal WhatsApp), `FR-04` (Kanal Telegram & Inverted OTP)  
> **Aktor:** `ACT-01` (Guest), `ACT-02` (Owner Free), `ACT-03` (Owner Pro), `ACT-04` (Pelanggan Umum)

---

## 1. Ringkasan Domain & Aturan Bisnis Mutlak (*Invariants*)

Domain ini mengatur siklus hidup koneksi bot WhatsApp (Baileys v7 + Redis Auth State) dan Bot Telegram (Grammy + Inverted OTP) yang terikat mutlak pada identitas tenant `owner_id`.

**Invariants:**
- **Larangan Sesi `"default"`:** Setiap sesi WhatsApp wajib memakai pola `owner_<owner_id_underscored>`. Permintaan dengan `session_id = "default"` atau `owner_id` kosong wajib gagal secara tertutup (*fail-closed*).
- **1 Nomor / 1 Token = 1 Tenant:** Satu nomor WhatsApp dan satu token Bot Telegram hanya boleh aktif pada satu akun pemilik bisnis.
- **Immutability `owner_id` pada `channel_connections`:** Kolom `owner_id` tidak dapat ditimpa lintas akun; klaim ulang oleh akun Gmail yang berbeda wajib ditolak.
- **Auto-Restore Startup Tanpa Fallback `.env`:** Saat `apps/bot` restart, sesi dipulihkan hanya dari `GET /api/internal/channels/active` bagi sesi `owner_*` yang sudah memiliki kredensial valid.

---

## 2. Kebutuhan Fungsional (`FR-03` & `FR-04`) — Format EARS

| ID | Pernyataan Kebutuhan (EARS) | Prioritas |
| :--- | :--- | :---: |
| `FR-03.1` | `WHILE` nomor WhatsApp belum ditautkan melalui scan QR oleh Owner yang sudah login, `THE SYSTEM SHALL` tidak menginisialisasi sesi fallback `"default"` dan mengabaikan pesan masuk ke nomor tersebut. | `P0` |
| `FR-03.2` | `WHEN` Owner meminta QR WhatsApp (`GET /api/bot/whatsapp/status` -> `GET /whatsapp/qr/:sessionId`) dan memindainya dari aplikasi WhatsApp, `THE SYSTEM SHALL` menyimpan kredensial Baileys pada kunci Redis `wa:session:owner_<id>`, memperbarui `channel_connections.status = 'connected'`, dan menampilkan status terhubung realtime di tab **Kanal**. | `P0` |
| `FR-03.3` | `WHEN` QR Code melewati masa berlaku tanpa dipindai atau sesi belum paired mengalami timeout 408, `THE SYSTEM SHALL` menahan loop reconnect agresif dan mengizinkan Owner me-reset/memuat ulang QR (`POST /api/bot/whatsapp/reset`). | `P2` |
| `FR-03.4` | `IF` Owner B memindai QR menggunakan nomor WhatsApp yang sudah terhubung ke Owner A (`POST /api/internal/channel/check-conflict` & pengecekan in-memory registry), `THEN THE SYSTEM SHALL` memutus pairing tidak sah, mengirim pesan peringatan keamanan, dan mempertahankan sesi milik Owner A tetap aman. | `P0` |
| `FR-03.5` | `WHEN` Owner A yang sama menghubungkan ulang nomor WhatsApp miliknya sendiri (*seamless reconnect*), `THE SYSTEM SHALL` mengenali kesamaan `owner_id`, menggantikan soket lama dengan bersih, dan menyambung ulang tanpa error konflik. | `P1` |
| `FR-03.6` | `WHEN` perangkat WhatsApp melakukan *Log out* permanen dari HP (kode 401/403 atau event QR ulang pada sesi terdaftar), `THE SYSTEM SHALL` menghentikan timer reconnect, menghapus kredensial sesi, dan memanggil `POST /api/internal/whatsapp/on-logged-out` agar status DB & UI otomatis menjadi `disconnected`. | `P1` |
| `FR-03.7` | `WHEN` Owner mengklik **Putuskan Koneksi** (`POST /api/bot/whatsapp/disconnect`), `THE SYSTEM SHALL` menghentikan sesi di `apps/bot` (`POST /whatsapp/session/stop/:sessionId`), membersihkan kredensial Redis/disk, dan menandai `channel_connections` sebagai `disconnected`. | `P2` |
| `FR-04.1` | `WHEN` Owner memasukkan token Bot Telegram pada tab **Kanal** (`POST /api/bot/telegram/verify`), `THE SYSTEM SHALL` memvalidasi token ke API Telegram; `IF` token tidak valid atau sudah dipakai tenant lain, `THEN THE SYSTEM SHALL` menolak dengan pesan error yang jelas. | `P0` |
| `FR-04.2` | `WHEN` token Bot Telegram valid dan belum diklaim tenant lain, `THE SYSTEM SHALL` mengenkripsi token di `channel_connections`, mendaftarkan instance bot pada `apps/bot`, dan menampilkan status **Terhubung**. | `P0` |
| `FR-04.3` | `WHEN` Owner meminta kode verifikasi Telegram (`POST /api/internal/telegram/generate-otp`) lalu mengirim perintah `/otp <kode>` di chat pribadi ke bot miliknya (`POST /api/bot/telegram/verify-otp`), `THE SYSTEM SHALL` memverifikasi kode pada `channel_link_codes`, mengikat `telegram_owner_chat_id`, dan menambahkan akun Telegram Owner dengan status terlindungi. | `P0` |
| `FR-04.4` | `IF` pihak lain mengirim `/otp` dengan kode salah/kedaluwarsa atau mengirim `/otp` di dalam grup Telegram, `THEN THE SYSTEM SHALL` menolak verifikasi dan tidak memberikan hak akses Owner/Asisten. | `P1` |

---

## 3. Kontrak Antarmuka

- **HTTP Endpoints (`apps/api`):**
  - Owner/Bot: `GET /api/owner/kanal/status`, `GET /api/bot/whatsapp/status`, `POST /api/bot/whatsapp/reset`, `POST /api/bot/whatsapp/disconnect`, `POST /api/bot/telegram/verify`, `POST /api/bot/telegram/disconnect`, `POST /api/bot/telegram/test`, `POST /api/bot/telegram/verify-otp`
  - Internal Bridge: `GET /api/internal/channels/active`, `POST /api/internal/channel/check-conflict`, `POST /api/internal/whatsapp/on-logged-out`, `POST /api/internal/telegram/generate-otp`
- **Bot Gateway Endpoints (`apps/bot`):**
  - `GET /whatsapp/qr/:sessionId`, `GET /whatsapp/status/:sessionId`, `POST /whatsapp/session/reset/:sessionId`, `POST /whatsapp/session/stop/:sessionId`, `POST /telegram/verify`, `GET /telegram/status/:botId`, `POST /telegram/stop/:botId`, `POST /send`
- **Database (`PostgreSQL` & `Redis`):**
  - Tabel: `channel_connections`, `channel_link_codes`, `channel_access_rules`
  - Function/Trigger: `resolve_channel_identity`, `trigger_prevent_owner_id_change`, `trigger_prevent_nonnull_owner_id_change`
  - Redis Keys: `wa:session:owner_<uuid>` (hash field `__creds__` & key Baileys)

---

## 4. Transisi Status & Kasus Batas
- WhatsApp Lifecycle: `disconnected -> qr_ready -> connecting -> open (connected) -> [408/515/440: backoff_reconnect] | [401/403/unpair: logged_out -> disconnected] | [conflict: halt_conflict]`.
- Startup Auto-Restore: `apps/bot` hanya memulihkan sesi `owner_*` dengan kredensial tersimpan (mengabaikan sesi kosong agar tidak men-generate QR liar saat restart) dan idempoten untuk bot Telegram yang sudah aktif.

---

## 5. Pemetaan Verifikasi
- **Whitebox Unit & Integration:**
  - [`whatsapp_multitenant_session_isolation.unit.test.ts`](../../../apps/api/tests/unit/bot/whatsapp_multitenant_session_isolation.unit.test.ts), [`whatsapp_logged_out_sync.unit.test.ts`](../../../apps/api/tests/unit/bot/whatsapp_logged_out_sync.unit.test.ts)
  - [`bot_gateway_proxy.integration.test.ts`](../../../apps/api/tests/integration/bot/bot_gateway_proxy.integration.test.ts), [`kanal_status_and_disconnect.integration.test.ts`](../../../apps/api/tests/integration/bot/kanal_status_and_disconnect.integration.test.ts), [`whatsapp_logged_out_sync.integration.test.ts`](../../../apps/api/tests/integration/bot/whatsapp_logged_out_sync.integration.test.ts), [`telegram_inverted_otp.integration.test.ts`](../../../apps/api/tests/integration/bot/telegram_inverted_otp.integration.test.ts), [`telegram_verify_hardening.integration.test.ts`](../../../apps/api/tests/integration/bot/telegram_verify_hardening.integration.test.ts)
  - Bot Native: [`conflict_detection.test.ts`](../../../apps/bot/tests/whatsapp/conflict_detection.test.ts), [`connection_lifecycle.test.ts`](../../../apps/bot/tests/whatsapp/connection_lifecycle.test.ts), [`whatsapp_reconnect_resilience.test.ts`](../../../apps/bot/tests/whatsapp/whatsapp_reconnect_resilience.test.ts), [`redis.auth.test.ts`](../../../apps/bot/tests/whatsapp/redis.auth.test.ts), [`whatsapp.test.ts`](../../../apps/bot/tests/whatsapp/whatsapp.test.ts), [`session_restore.unit.test.ts`](../../../apps/bot/tests/common/session_restore.unit.test.ts)
- **Blackbox Scenarios:** `BB-03.1`, `BB-03.2`, `BB-03.3`, `BB-03.4`, `BB-03.5`, `BB-03.6`, `BB-03.7`, `BB-04.1`, `BB-04.2`, `BB-04.3`, `BB-04.4`, `BB-04.5`
