# Rancangan Ulang Perbaikan #2: Ketahanan Auto-Reconnect & Deteksi Putus Server WA (`apps/bot`)

Dokumen ini merancang perbaikan menyeluruh untuk siklus koneksi WhatsApp Baileys (`@whiskeysockets/baileys` v7) di `apps/bot/src/whatsapp/` agar tahan terhadap timeout jaringan (`408`, `428`, `500`, `503`, `515`) sekaligus tetap akurat mendeteksi pemutusan perangkat dari HP melalui server WhatsApp (`401`/`403` maupun event `qr` pencabutan).

---

## 1. Masalah yang Diselesaikan

1. **False QR Hold saat Reconnect `408` (`connection.handler.ts` L188–L200):**
   Sesi sudah terotentikasi di Redis (`creds.registered = true`) saat me-reconnect berada pada `status = 'connecting'` dan `phoneNumber = undefined`. Jika terjadi `408` sebelum `'open'`, kondisi lama `!entry.phoneNumber || entry.status === 'connecting'` menyangkanya sedang mode QR dan mematikan auto-reconnect selamanya (kejadian `14:10 WITA`).
2. **Counter Backoff Ter-reset ke `0` (`bot.manager.ts` L103 & L160):**
   `reconnect()` memanggil `registerSession()` yang selalu me-reset `reconnectAttempts = 0`, sehingga backoff eksponensial tidak pernah naik di atas `3 detik`.
3. **Belum Ada Single-Flight Mutex Reconnect:**
   Timer close, API wakeup, atau panggilan berdekatan dapat memicu pembuatan 2 soket paralel untuk `sessionId` yang sama saat `await useRedisAuthState(...)`.
4. **Penyelarasan Deteksi Pemutusan oleh Server WA vs Putus Jaringan:**
   Memastikan penghapusan/henti timer `logged_out` (`401`/`403`) dan munculnya `qr` pencabutan pada sesi yang sebelumnya `isRegistered === true` tidak pernah berbenturan dengan auto-reconnect jaringan.
5. **Tidak Ada Watchdog Anti-Zombie & Outbound Wakeup:**
   Sesi terdaftar yang terjebak di `'close'` tanpa timer tidak pernah bangun sendiri (menyebabkan pengingat gagal di `14:50` dan `15:00 WITA`).

---

## 2. Arsitektur Solusi (`AGENTS.md` File-Level SRP)

### A. State Identitas Otentikasi pada `WhatsAppSessionEntry` ([session.types.ts](./session/session.types.ts))
Tambahkan field pelacakan otentikasi:
- `isRegistered: boolean`: diinisialisasi saat memuat `authState`: `Boolean(authState.creds?.registered || authState.creds?.me?.id)`. Di-set `true` pada `creds.update` (saat `registered` aktif) dan `connection === 'open'`; di-reset `false` hanya saat `logged_out`, `conflict`, `resetSession`, atau ketika event `qr` baru diterima.
- `lastConnectedAt?: number` & `lastDisconnectReason?: string`.

### B. Penanganan Dual Sinyal Pemutusan dari Server WhatsApp ([connection.handler.ts](./events/connection.handler.ts))
Memisahkan secara tegas pemutusan jaringan vs pencabutan perangkat oleh HP/server WA:

1. **Saat `qr` Diterima (`if (qr)`):**
   - Jika sebelumnya **`entry.isRegistered === true`** (artinya kredensial Redis lama ditolak oleh server WA / perangkat dicabut saat offline / sesi >14 hari kedaluwarsa sehingga WA menerbitkan QR baru):
     - Turunkan `entry.isRegistered = false`, `entry.phoneNumber = undefined`, `entry.status = 'qr_ready'`, dan hentikan `entry.reconnectTimer`.
     - Panggil `apiClient.notifyWhatsAppLoggedOut(sessionId, resolvedOwnerId)` agar status di Dashboard/PostgreSQL sinkron menjadi `disconnected`.
     - **PENTING:** **Jangan** memanggil `entry.clearSession()` di dalam handler `if (qr)`, karena soket aktif baru tersebut membutuhkan keypair baru di storage agar Owner bisa langsung memindai QR Code yang tampil di Dashboard.
2. **Saat `connection === 'close'`:**
   Didelegasikan ke fungsi klasifikasi murni `classifyDisconnectDecision`:
   - `401` / `403` / `disconnectReason.loggedOut` → **`'logged_out'`**: hentikan timer, set `isRegistered = false` & `status = 'logged_out'`, bersihkan sesi Redis (`clearSession()`), panggil `apiClient.notifyWhatsAppLoggedOut(...)`, **STOP** reconnect.
   - `entry.status === 'conflict'` → **`'halt_conflict'`**: stop total (proteksi 1 nomor 1 owner).
   - `515` (`restartRequired`) → **`'immediate_reconnect'`**: jeda `500 ms` (tetap berjalan walau `!isRegistered` untuk menyelesaikan handshake QR).
   - `440` (`connectionReplaced`) → **`'slow_backoff_reconnect'`**: gunakan jeda awal lebih panjang (`min 30s`) agar tidak bertabrakan cepat jika ada instance/koneksi ganda.
   - `!entry.isRegistered` (sesi kosong menunggu scan QR) → **`'hold_qr'`**: tahan auto-reconnect agar QR Code di layar tidak berkedip/looping.
   - **`entry.isRegistered === true`** (termasuk saat `status === 'connecting'` atau `!entry.phoneNumber`) → **`'backoff_reconnect'`**.

### C. Koordinator Reconnect Terfokus (`whatsapp/session/reconnect-coordinator.ts` — File Baru, ~130 baris)
- **Single-Flight Mutex (`reconnectingPromises: Map<string, Promise<void>>`):** menjamin hanya 1 siklus `stop -> load creds -> makeWASocket` per `sessionId` dalam satu waktu; `finally` selalu melepas mutex.
- **Backoff Eksponensial + Jitter ±20% & Mode Slow Watchdog:**
  - Percobaan `1..10`: `3s → 6s → 12s → 24s → 48s → 60s` (`reconnectAttempts` diwariskan lewat opsi `preserveReconnectAttempts` di `registerSession`, dan **hanya** di-reset ke `0` saat `connection === 'open'`).
  - Percobaan `> 10` (gangguan panjang / ISP down): pindah ke **Slow Watchdog Interval (`5 menit / 300_000 ms`)** — tidak pernah menyerah permanen kecuali mendapat `loggedOut` atau `qr` pencabutan.
- **Error Guard Saat Eksekusi Reconnect:** Jika `useRedisAuthState` atau `makeWASocket` throw error (misal Redis timeout sementara), koordinator tetap menjadwalkan retry berikutnya.

### D. Watchdog Anti-Zombie & Outbound Wakeup (`session-watchdog.ts` — File Baru, ~65 baris & [outbound.sender.ts](./dispatch/outbound.sender.ts))
- **`SessionWatchdog`:** Berjalan tiap `60 detik` (dibersihkan pada `stopAll()`). Memindai semua sesi di `sessionRegistry`: jika ada `entry.isRegistered && entry.status === 'close' && !entry.isDestroyed && !entry.reconnectTimer`, langsung memicu `reconnectCoordinator.executeReconnect(sessionId)`.
- **`OutboundSender` Wakeup:** Saat pengiriman pesan/reminder menemukan `entry.status === 'close'` tetapi `entry.isRegistered === true`, langsung memicu `onTriggerReconnectIfIdle(entry.sessionId)` secara non-blocking agar sesi bangun untuk batch berikutnya.

---

## 3. Rencana Berkas (`AGENTS.md`: `< 400` Baris/Berkas)

| Berkas | Aksi | Tanggung Jawab Tunggal | Estimasi Baris |
| :--- | :---: | :--- | :---: |
| `apps/bot/src/whatsapp/session/reconnect-coordinator.ts` | **Baru** | Klasifikasi disconnect, backoff+jitter, slow-poll, & single-flight mutex | ~130 |
| `apps/bot/src/whatsapp/session/session-watchdog.ts` | **Baru** | Interval 60s pemulihan sesi terdaftar berstatus `close` tanpa timer | ~65 |
| `apps/bot/src/whatsapp/session/session.types.ts` | Modifikasi | Tambah `isRegistered`, `lastConnectedAt`, `lastDisconnectReason` | ~22 |
| `apps/bot/src/whatsapp/events/connection.handler.ts` | Modifikasi | Deteksi `qr` pada sesi terdaftar, delegasi `classifyDisconnectDecision` | ~200 |
| `apps/bot/src/whatsapp/bot.manager.ts` | Modifikasi | Preservasi `reconnectAttempts`, event `creds.update -> isRegistered`, integrasi Coordinator & Watchdog | ~330 |
| `apps/bot/src/whatsapp/dispatch/outbound.sender.ts` | Modifikasi | Trigger passive wakeup saat outbound menemui sesi `isRegistered` di `'close'` | ~85 |
| `apps/bot/tests/whatsapp_reconnect_resilience.test.ts` | **Baru** | 10 kasus uji terisolasi (pakai `node:test` / `tsx --test`) | ~260 |

---

## 4. Rencana Matriks Pengujian Lengkap (`whatsapp_reconnect_resilience.test.ts`)

Seluruh kasus diuji deterministik (mock socket, storage Redis, & clock/timers) memakai runner bawaan `apps/bot` (`tsx --test`):

1. **`TC-REC-01` — `408` Saat `connecting` pada Sesi Terdaftar (`14:10 WITA` Case):**
   `isRegistered: true`, `status: 'connecting'`, `phoneNumber: undefined` menerima close `408` → keputusan WAJIB `'backoff_reconnect'` (tidak tertahan sebagai mode QR).
2. **`TC-REC-02` — `408` Saat Sesi Baru Menunggu Scan QR (`qr_ready`):**
   `isRegistered: false`, `status: 'qr_ready'` menerima `408` → keputusan `'hold_qr'`, timer reconnect ditahan agar QR Code stabil.
3. **`TC-REC-03` — Handshake Wajib QR `515` (`restartRequired`):**
   Sesi baru sesaat setelah scan QR menerima `515` → keputusan `'immediate_reconnect'` (`500 ms`) meski `isRegistered === false`.
4. **`TC-REC-04` — Owner Putus Perangkat dari HP Saat Online (`401` / `403`):**
   Sesi `'open'` mendapat `DisconnectReason.loggedOut` (`401` atau `403`) → set `status = 'logged_out'`, `isRegistered = false`, bersihkan timer, panggil `clearSession()` & `apiClient.notifyWhatsAppLoggedOut()`, **tidak** menjadwalkan reconnect.
5. **`TC-REC-05` — HP Memutus Perangkat Saat Bot Sempat `close` → Ditolak `401` Saat Reconnect:**
   Sesi `isRegistered: true` menjalankan reconnect memakai kredensial lama, lalu server membalas `401` → langsung turun ke `'logged_out'`, hapus kredensial, lapor API, stop loop.
6. **`TC-REC-06` — Server WA Mengeluarkan `qr` Baru Pada Sesi yang Sebelumnya `isRegistered: true`:**
   Saat reconnect, WA mengirim event `{ qr: 'NEW_QR_DATA' }` → `isRegistered` turun ke `false`, `phoneNumber = undefined`, `status = 'qr_ready'`, timer reconnect dibersihkan, `notifyWhatsAppLoggedOut()` dipanggil ke API, dan **`clearSession()` TIDAK dipanggil** agar soket QR tetap bisa di-scan.
7. **`TC-REC-07` — Penanganan Konflik Nomor Meseid vs Stream `440` (`connectionReplaced`):**
   - `entry.status === 'conflict'` → `'halt_conflict'` (stop total, tidak menyentuh ulang).
   - Stream `440` eksternal → memakai slow backoff (`>= 30s`) alih-alih hammering `3s`.
8. **`TC-REC-08` — Preservasi `reconnectAttempts`, Backoff + Jitter, & Slow Watchdog `5 Menit`:**
   Simulasi gagal berturut-turut via `registerSession(..., { preserveReconnectAttempts })`: counter naik `0 → 1 → 2 → ... → 11` (tidak reset jadi `0`), delay naik bertahap lalu masuk mode slow-poll `300_000 ms`, dan baru kembali `0` ketika event `connection === 'open'`.
9. **`TC-REC-09` — Single-Flight Mutex & Error Recovery Reconnect:**
   3 panggilan `executeReconnect(sessionId)` berbarengan hanya membangun 1 soket; jika percobaan ke-1 throw error saat memuat Redis/soket, mutex tetap terlepas di `finally` dan percobaan ke-2 tetap terjadwal.
10. **`TC-REC-10` — Watchdog Anti-Zombie 60s & Auto-Wakeup di `OutboundSender`:**
    - Watchdog membangunkan sesi `isRegistered: true` yang macet di `'close'` tanpa timer, namun **melewati** sesi `'logged_out'`, `'conflict'`, atau `'qr_ready'`.
    - `OutboundSender.sendMessage` saat gagal karena `status: 'close'` memicu hook wakeup hanya jika `entry.isRegistered === true`.
