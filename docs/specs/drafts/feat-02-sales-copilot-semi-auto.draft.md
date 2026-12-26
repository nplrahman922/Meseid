# Draft Spesifikasi Fitur 2: AI Sales Co-Pilot Semi-Otomatis (ON/OFF)

> **Dokumen:** `docs/specs/drafts/feat-02-sales-copilot-semi-auto.draft.md`  
> **Status:** DRAFT — Disimpan untuk Fase Implementasi Berikutnya (setelah Fitur 1: Live Spreadsheet KB)  
> **Aktor:** `ACT-02` (Owner Free), `ACT-03` (Owner Pro), `ACT-04` (Pelanggan Umum)

---

## 1. Ringkasan Konsep Produk

Fitur ini melengkapi Meseid dengan kemampuan **AI Sales Co-Pilot Semi-Otomatis** yang **seluruh sub-fiturnya dapat dihidupkan atau dimatikan (`ON / OFF`)** oleh Owner secara independen:

1. **Deteksi Pelanggan Potensial (*Hot Lead Alert*):** AI mengenali sinyal minat beli tinggi dan mengirim notifikasi ringkas ke Telegram/WA Owner (dengan cooldown anti-spam).
2. **Eskalasi Terstruktur (*Handoff* Tier 3):** AI mendeteksi kondisi kritis (bukti transfer/gambar pembayaran, komplain/refund, penawaran B2B, emosi marah, atau aturan kustom Owner), mengirim pesan transisi sopan, otomatis mengaktifkan **Human Takeover**, dan mengirim alert prioritas + ringkasan siap-salin ke Owner.
3. **Human Takeover (Pause / Mute AI per Kontak):** Mendukung pause/resume manual per kontak serta **Auto-Mute otomatis** ketika Owner membalas manual langsung dari HP WhatsApp (`fromMe` non-bot) atau saat terjadi Eskalasi Tier 3.
4. **Follow-Up Scheduler Semi-Otomatis (*Approval First*):** Cron job yang mendeteksi prospek "digantung" (*"bentar Mas saya baca-baca dulu"*, *"mikir dulu"*, *"nanti awal bulan"*), menyiapkan draf pesan follow-up kontekstual saat jatuh tempo, dan **menunggu persetujuan Owner** sebelum dikirim ke pelanggan (aman dari risiko ban WhatsApp & salah kirim).

---

## 2. Saklar Kontrol Granular (`bot_configs.sales_copilot_config`)

Seluruh fitur berada di bawah saklar eksplisit yang dapat dihidupkan/dimatikan kapan saja oleh Owner:

- `hot_lead_alert_enabled`: `boolean` (default `false`) — Notif Owner saat AI mendeteksi pelanggan potensial.
  - `hot_lead_criteria`: teks opsional kriteria potensial versi bisnis Owner.
  - `hot_lead_cooldown_hours`: default `24` jam per kontak agar tidak spam.
- `handoff_escalation_enabled`: `boolean` (default `false`) — Eskalasi otomatis Tier 3 + pesan transisi + auto-mute + alert Owner.
  - `escalation_rules`: teks kustom kondisi eskalasi (default: bukti transfer, komplain/refund, B2B/kerjasama, emosi marah).
  - `escalate_payment_images`: `boolean` (default `true`) — Gambar dengan indikasi bukti transfer otomatis memicu eskalasi.
- `auto_mute_on_owner_reply_enabled`: `boolean` (default `false`) — Otomatis pause AI saat Owner mengetik balasan manual langsung dari HP WA.
  - `auto_mute_duration_hours`: `number | null` (mis. `12`, `24`, atau `null` = permanen sampai Resume manual).
- `followup_scheduler_enabled`: `boolean` (default `false`) — Penjadwalan follow-up semi-otomatis untuk prospek menggantung.
  - `followup_mode`: `'semi_auto'` (default wajib di fase awal: **Approval First**, tidak pernah kirim otomatis tanpa persetujuan Owner).
  - `default_followup_days`: angka hari default (mis. `3`, `7`, `14`, `30`) atau berjenjang.
  - `allow_ai_date_extraction`: `boolean` (default `true`) — Jika pelanggan bilang *"nanti awal bulan"*, AI menyarankan tanggal jatuh tempo tersebut.
- `notify_channel`: `'auto' | 'telegram' | 'whatsapp'` — Menggunakan infrastruktur notifikasi Owner yang sudah ada (`resolveReminderTargetsAction` + `sendBotChannelMessageAction`).

---

## 3. Rancangan Alur Kerja Utama

### A. Klasifikasi Sinyal Percakapan (Hemat Token)
- Pada pipeline persona `admin` (Pelanggan), output terstruktur AI menyertakan sinyal opsional `lead_signal`:
  - `status`: `'browsing' | 'warm_lead' | 'hot_lead' | 'stalled_pending' | 'handoff_required' | 'not_interested'`
  - `summary`: Ringkasan singkat kebutuhan/paket/domisili pelanggan.
  - `reason`: Alasan klasifikasi (mis. *"Sudah tanya harga Privat SketchUp Semarang dan bilang mau baca dulu"*).
  - `suggested_followup_at`: Tanggal ISO opsional jika pelanggan menyebut waktu tertentu.
- Tidak memerlukan panggilan LLM ekstra di setiap pesan.

### B. Mekanisme Auto-Mute pada `apps/bot` (Anti-Tabrakan Owner vs AI)
- Di Baileys WhatsApp, balasan bot dan balasan manual Owner dari HP sama-sama menghasilkan `key.fromMe === true`.
- Solusi: `apps/bot` mencatat sementara `messageId` setiap pesan yang dikirim oleh bot (TTL ~120 detik di Redis/memory).
- Ketika event `messages.upsert` datang dengan `fromMe === true` dan `messageId` **tidak** ada di daftar kirim bot → kenali sebagai **balasan manual Owner** → kirim sinyal internal ke `apps/api` untuk menyetel `ai_muted_until` / `takeover_state = 'human_takeover'` pada `channel_access_rules` kontak tersebut (bila `auto_mute_on_owner_reply_enabled = true`).

### C. Alur Semi-Otomatis Follow-Up Prospek Digantung
1. **Penjadwalan:** Saat `followup_scheduler_enabled = true` dan prospek masuk `stalled_pending` (atau `hot_lead` tidak merespons setelah batas waktu), buat record di tabel `lead_followups` dengan status `scheduled`.
2. **Smart Auto-Cancel:**
   - Pelanggan chat lagi sebelum jatuh tempo → status berubah `cancelled_by_reply` dan dievaluasi ulang dari obrolan terbaru.
   - Owner menandai kontak `deal` atau `do_not_contact` → seluruh antrean `scheduled` dibatalkan (`cancelled_by_owner`).
3. **Cron Jatuh Tempo (`dispatch-due-followups.job.ts`):**
   - Hanya berjalan pada jam operasional aman (mis. `09.00–19.00` sesuai zona waktu Owner).
   - Men-generate draf pesan follow-up personal berdasarkan ringkasan obrolan terakhir, mengubah status menjadi `awaiting_approval`, dan mengirim notifikasi ke Owner.
4. **Persetujuan Owner (Semi-Otomatis):**
   - Owner melihat draf di **Dashboard Web** (dan opsional via tombol interaktif **Telegram**) → pilih **`Kirim Sekarang`**, **`Edit & Kirim`**, **`Tunda (+X hari)`**, **`Tandai Deal`**, atau **`Lewati`**.
   - Saat dikirim, bot menerapkan *typing delay* alami dan jeda drip (1–2 menit antar kontak bila Owner menyetujui beberapa kontak sekaligus) guna menjaga keamanan nomor WhatsApp.
   - Ketika pelanggan membalas pesan follow-up tersebut, AI langsung melanjutkan percakapan secara otomatis.

---

## 4. Rancangan Tabel Database Awal (Draft)

1. **Perluasan `channel_access_rules`:**
   - `takeover_state text NOT NULL DEFAULT 'ai_active' CHECK (takeover_state IN ('ai_active', 'human_takeover'))`
   - `ai_muted_until timestamptz`
   - `muted_reason text`
   - `lead_stage text DEFAULT 'none' CHECK (lead_stage IN ('none', 'browsing', 'warm', 'hot', 'pending_followup', 'handoff', 'deal', 'lost'))`
   - `lead_summary text`
   - `last_lead_alert_at timestamptz`
2. **Tabel baru `lead_followups` (dilindungi RLS `owner_id`):**
   - `id`, `owner_id`, `channel`, `contact_id`, `contact_name`, `lead_summary`, `trigger_reason`, `scheduled_for`, `draft_message`, `status` (`scheduled` | `awaiting_approval` | `approved_queued` | `sent` | `snoozed` | `cancelled_by_reply` | `cancelled_by_owner` | `failed`), `attempt_no`, `approved_at`, `sent_at`, `created_at`, `updated_at`.

---

## 5. Daftar Keputusan Terbuka (Untuk Dikunci Sebelum Implementasi Fitur 2)

1. **Jalur Approval Follow-Up:** Apakah cukup via Dashboard Web + Notif teks ke Telegram/WA Owner, atau langsung sekalian dengan **Inline Button Telegram** (`Kirim` / `Tunda` / `Batal`)?
2. **Durasi Default Human Takeover:** Saat auto-mute aktif karena Owner balas manual di WA, apakah default-nya **timer (mis. 12–24 jam)** atau **permanen sampai Resume manual**?
3. **Deteksi Gambar Bukti Transfer:** Apakah gambar tanpa teks / ber-caption transfer dari pelanggan langsung memicu eskalasi Tier 3 tanpa perlu menunggu analisis VLM, atau lewat kombinasi caption + VLM?
4. **Akses Paket:** Apakah Sales Co-Pilot dibuka untuk paket Free & Pro (dengan batas kuota follow-up/bulan pada Free) atau khusus Pro?
