# Spesifikasi Domain 06: Penjadwalan Tunggal & Majemuk, Google Calendar, Booking & Reminder

> **Dokumen:** `docs/specs/domains/06-scheduling-calendar-booking.spec.md`  
> **Cakupan Requirement:** `FR-09` (Jadwal Tunggal/Batch, Google Calendar 2-Arah, Booking 2-Langkah, Grup Opsi B, Reminder Worker)  
> **Aktor:** `ACT-02` (Owner Free), `ACT-03` (Owner Pro), `ACT-04` (Pelanggan Umum), `ACT-05` (Anggota Grup)

---

## 1. Ringkasan Domain & Aturan Bisnis Mutlak (*Invariants*)

Domain ini mengelola kalender bisnis Owner secara terpadu lewat web maupun chat (tunggal dan majemuk/batch), sinkronisasi 2 arah Google Calendar, antrean booking pelanggan 2-langkah, kebijakan privasi kalender grup (**Opsi B**), serta worker pengingat otomatis.

**Invariants:**
- **Jadwal Majemuk (Batch) & Fast-Path Konfirmasi:** Ketika Owner mengajukan 1 atau beberapa jadwal sekaligus melalui chat, sistem menyimpannya sebagai `pending_actions` (tunggal maupun array batch) dan saat Owner membalas konfirmasi singkat (*"ya"*, *"oke"*, *"simpan"*), sistem langsung mengeksekusi penyimpanan via *fast-path* tanpa memanggil ulang LLM atau menahan transaksi DB.
- **Kebijakan Kalender Grup (Opsi B):** Di grup berperan `admin` (Admin Toko), akses Google Calendar dan daftar agenda Owner **mutlak diblokir**; di grup berperan `assistant`, pembuatan/pengecekan jadwal diizinkan sesuai hak peran Asisten.
- **Never Downgrade OAuth Scopes:** Login SSO biasa (tanpa scope Calendar) dilarang menimpa token Google Calendar yang sudah terhubung di `google_connections`.
- **Anti-Duplicate Reminder:** Worker pengingat menerapkan *race guard* sehingga setiap pengingat dikirim tepat satu kali ke target DM atau grup sesuai konfigurasi routing.

---

## 2. Kebutuhan Fungsional (`FR-09`) — Format EARS

| ID | Pernyataan Kebutuhan (EARS) | Prioritas |
| :--- | :--- | :---: |
| `FR-09.1` | `WHEN` Owner menghubungkan Google Calendar (`GET /api/owner/jadwal/google-status`, `PUT /api/owner/jadwal/google-calendar`) dan membuat jadwal melalui web (`POST /api/owner/jadwal/schedules`), `THE SYSTEM SHALL` menyimpan jadwal di tabel `schedules` dan menyinkronkannya ke Google Calendar sesuai zona waktu IANA Owner (termasuk dukungan event *All-Day* dan deteksi bentrok FreeBusy). | `P2` |
| `FR-09.2` | `WHEN` Owner meminta pembuatan 1 jadwal melalui chat (mendukung 12 bahasa & dialek daerah seperti Jawa/Sunda serta rentang durasi fleksibel) lalu membalas konfirmasi, `THE SYSTEM SHALL` mengeksekusi *fast-path* `fn_confirm_pending_action`, menyimpan jadwal ke PostgreSQL, dan menyinkronkannya ke Google Calendar tanpa *looping* konfirmasi. | `P0` |
| `FR-09.3` | `WHEN` Owner mengirim beberapa agenda dalam satu pesan (*jadwal majemuk / batch*) lalu mengonfirmasi draf batch, `THE SYSTEM SHALL` menyimpan seluruh item jadwal ke `schedules` secara serentak dan menyinkronkan setiap item ke Google Calendar. | `P0` |
| `FR-09.4` | `WHEN` Owner mengubah jam/pengingat (`PUT /api/owner/jadwal/schedules/:id/reminder`) atau menghapus jadwal (`DELETE /api/owner/jadwal/schedules/:id`) melalui chat maupun web, `THE SYSTEM SHALL` memperbarui/menghapus event terkait pada Google Calendar dan merekonsiliasi event yang dihapus dari sisi Google saat `POST /api/owner/jadwal/sync-google`. | `P2` |
| `FR-09.5` | `WHILE` saklar Booking Pelanggan (`PUT /api/owner/jadwal/booking-settings`) berstatus OFF, `THE SYSTEM SHALL` menolak permintaan booking pelanggan secara sopan dan mencegat klaim booking palsu (`guardFakeCustomerBookingReply`); `WHILE` berstatus ON, `THE SYSTEM SHALL` memandu booking 2-langkah (ajukan -> konfirmasi), mencari slot kosong sesuai `business_hours`, menyimpan ke `bookings`, dan mengirim notifikasi ke Owner (beserta opsi respon/usulan waktu alternatif `respond` / `propose-time`). | `P1` |
| `FR-09.6` | `IF` permintaan akses kalender berasal dari grup WhatsApp/Telegram berperan `admin`, `THEN THE SYSTEM SHALL` memblokir akses kalender (Kebijakan Opsi B); `WHERE` grup berperan `assistant`, `THE SYSTEM SHALL` mengizinkan pengelolaan jadwal dengan isolasi draf grup. | `P1` |
| `FR-09.7` | `WHEN` waktu pengingat pada tabel `reminders` tercapai, `THE SYSTEM SHALL` menjalankan worker pengingat ber-anti-race-guard untuk mengirim pesan dengan sapaan yang sesuai ke target DM atau grup (menggunakan JID `@g.us` yang valid) tepat satu kali. | `P2` |

---

## 3. Kontrak Antarmuka

- **HTTP Endpoints (`apps/api` — prefix `/api/owner/jadwal`):**
  - Jadwal: `GET /schedules`, `POST /schedules`, `DELETE /schedules/:id`, `PUT /schedules/:id/reminder`
  - Booking: `GET /bookings`, `POST /bookings/:id/respond`, `POST /bookings/:id/propose-time`, `DELETE /bookings/cleanup`, `DELETE /bookings/:id`, `GET /booking-settings`, `PUT /booking-settings`
  - Google Calendar & Reminder: `GET /google-status`, `POST /sync-google`, `GET /google-calendars`, `PUT /google-calendar`, `DELETE /google-disconnect`, `GET /reminder-settings`, `PUT /reminder-settings`
- **Database (`PostgreSQL`):**
  - Tabel: `schedules`, `bookings`, `reminders`, `pending_actions`, `google_connections`
  - Function: `fn_check_conflict`, `fn_confirm_pending_action`
- **UI Panel (`apps/web`):**
  - [`apps/web/src/panels/users/jadwal/`](../../../apps/web/src/panels/users/jadwal/)

---

## 4. Transisi Status & Kasus Batas
- Booking Pelanggan: `Draft (pending_actions) -> Confirmed (bookings: pending) -> Owner Responds (approved -> schedules | rejected | proposed_new_time) -> Expired Cleanup`.
- Google Sync Guard: jika Google Calendar belum terhubung, `syncGoogleCalendarAction` wajib melempar `GoogleSyncError` (tidak memalsukan `syncedCount = 0`); jika event GCal tidak berubah, sinkronisasi dilewati agar tidak memicu *rate limit*.

---

## 5. Pemetaan Verifikasi
- **Whitebox Unit & Integration:**
  - [`schedule_batch_and_memory_alignment.unit.test.ts`](../../../apps/api/tests/unit/scheduling/schedule_batch_and_memory_alignment.unit.test.ts), [`schedule_duration_range.unit.test.ts`](../../../apps/api/tests/unit/scheduling/schedule_duration_range.unit.test.ts), [`schedule_parser_integration.unit.test.ts`](../../../apps/api/tests/unit/scheduling/schedule_parser_integration.unit.test.ts), [`nemotron_free_llm_first_schedule.unit.test.ts`](../../../apps/api/tests/unit/scheduling/nemotron_free_llm_first_schedule.unit.test.ts), [`whatsapp_schedule_intent_guard.unit.test.ts`](../../../apps/api/tests/unit/scheduling/whatsapp_schedule_intent_guard.unit.test.ts)
  - [`google_calendar_fixes.unit.test.ts`](../../../apps/api/tests/unit/scheduling/google_calendar_fixes.unit.test.ts), [`google_sync_reminder_fixes.unit.test.ts`](../../../apps/api/tests/unit/scheduling/google_sync_reminder_fixes.unit.test.ts), [`group_schedule_reminder_routing.unit.test.ts`](../../../apps/api/tests/unit/scheduling/group_schedule_reminder_routing.unit.test.ts), [`schedule_reminders_chat_worker.unit.test.ts`](../../../apps/api/tests/unit/scheduling/schedule_reminders_chat_worker.unit.test.ts), [`schedule_reminders_race_guard.unit.test.ts`](../../../apps/api/tests/unit/scheduling/schedule_reminders_race_guard.unit.test.ts), [`schedule_reminders_sync.unit.test.ts`](../../../apps/api/tests/unit/scheduling/schedule_reminders_sync.unit.test.ts)
  - [`customer_booking_switch_notification.unit.test.ts`](../../../apps/api/tests/unit/scheduling/customer_booking_switch_notification.unit.test.ts), [`booking_reply_markdown_translator.unit.test.ts`](../../../apps/api/tests/unit/scheduling/booking_reply_markdown_translator.unit.test.ts)
  - Integration: [`customer_booking_2step.integration.test.ts`](../../../apps/api/tests/integration/scheduling/customer_booking_2step.integration.test.ts), [`booking_queue_cleanup.integration.test.ts`](../../../apps/api/tests/integration/scheduling/booking_queue_cleanup.integration.test.ts), [`group_calendar_policy.integration.test.ts`](../../../apps/api/tests/integration/scheduling/group_calendar_policy.integration.test.ts), [`group_assistant_schedule_routing.integration.test.ts`](../../../apps/api/tests/integration/chat/group_assistant_schedule_routing.integration.test.ts), [`group_schedule_db_e2e.integration.test.ts`](../../../apps/api/tests/integration/chat/group_schedule_db_e2e.integration.test.ts)
  - Bot & Web: [`group_outbound_jid.test.ts`](../../../apps/bot/tests/whatsapp/group_outbound_jid.test.ts), [`jadwal.ui.test.ts`](../../../apps/web/src/panels/users/jadwal/jadwal.ui.test.ts)
- **Blackbox Scenarios:** `BB-09.1`, `BB-09.2`, `BB-09.3`, `BB-09.4`, `BB-09.5`, `BB-09.6`, `BB-09.7`
