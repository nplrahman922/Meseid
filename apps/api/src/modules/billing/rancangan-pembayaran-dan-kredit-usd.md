# Rancangan Pembayaran Midtrans, Tier Free/Pro, & Kredit Dolar (USD)

> **Status Dokumen:** Hasil Audit & Rangkuman Keputusan Arsitektur (*Pre-Implementation Blueprint*).  
> **Referensi Terkait:**  
> - [rancangan-mcp-dokumen-guardrail-dan-pricing-usd.md](../../../../docs/rancangan-mcp-dokumen-guardrail-dan-pricing-usd.md)  
> - [rancangan-pola-mcp-pembukuan.md](../documents/rancangan-pola-mcp-pembukuan.md)  
> - [rancangan-integrasi-keuangan-dan-billing-usd.md](../finance/rancangan-integrasi-keuangan-dan-billing-usd.md)

---

## 1. Status Audit Codebase Saat Ini (Kondisi Nyata)

### A. Database PostgreSQL (`apps/api/src/db/migrations/`)
- **Sudah tersedia (`010_billing_plans.sql`, `011_quota_functions.sql`, `012_ai_usage.sql`, `016_admin_views.sql`):**
  - Tabel `plans`, `plan_prices`, `topup_packages`, `subscriptions`, `quota_counters`, `token_topups`, `payment_history`, `ai_models`, `ai_model_presets`, dan `token_usage_logs`.
  - Fungsi `SECURITY DEFINER`: `fn_consume_quota(p_owner_id, p_tokens)` dan `fn_activate_subscription(p_order_id)`.
  - View admin: `v_admin_owners` dan `v_admin_token_usage`.
- **Masih memakai skema lama (perlu migrasi baru `041_*.sql`):**
  - `plans`, `plan_prices`, `topup_packages`, dan `fn_consume_quota` masih berbasis **kuota token flat & harga statis IDR** (`2.000.000` token/bln Rp 49.000, top-up `100.000` token Rp 20.000).
  - `ai_models` di `model-sync.ts` mengonversi tarif Vercel ke IDR dengan kurs hardcoded `USD_TO_IDR = 16000`.
  - `fn_activate_subscription` membandingkan `gross_amount` langsung dengan `plan_prices.price` statis (belum mendukung *Checkout Quote Lock* kurs live).

### B. Backend API & Chat Pipeline (`apps/api/src/`)
- **Modul Pembayaran (`modules/billing/`): Belum ada (0%).** Direktori `apps/api/src/modules/billing/` masih kosong; belum ada endpoint checkout, status billing, riwayat pembayaran, maupun webhook Midtrans di `routes/index.ts`.
- **Environment (`.env` & `config/env.ts`):** `MIDTRANS_SERVER_KEY` dan `MIDTRANS_CLIENT_KEY` di `.env` masih kosong dan belum dimuat di `EnvConfig` (`config/env.ts`).
- **Gating Tier yang Sudah Jalan:**
  - Owner baru otomatis diberi paket `'gratis'` saat provisioning (`modules/auth/auth.model.ts`).
  - Pemilihan preset model Pro ditolak untuk akun Gratis (`validate-preset-tier-access.action.ts`, HTTP 403 `TIER_INSUFFICIENT`), dan pipeline chat otomatis fallback ke `nemotron-free` jika Pro tidak aktif (`preset-resolver.ts`, `owner-resolver.ts`).
  - Fitur Vision OCR & Audio/VN ditolak pada preset Free (`media-preprocessor.ts`), dan Web Search hanya aktif jika preset mendukung (`discussion-orchestrator.ts`).
- **Gap Pipeline Saat Ini:**
  - `gateway-client.ts` sudah mem-parsing `usage.cost` (USD) dari Vercel AI Gateway, tetapi belum diteruskan oleh `chat-extractor.ts` / `guardrail.service.ts` dan belum ada pemotongan kuota/saldo maupun penulisan ke `token_usage_logs` saat chat berlangsung.
  - Batas `max_channels` belum ditegakkan di modul `bot`.
  - Di `chat.service.ts` baris 63, `isOwner` pada chat privat baru mengecek `persona === "assistant"` (perlu dikunci ke `Boolean(access.isVerifiedOwner && persona === "assistant")`).

### C. Frontend Web (`apps/web/src/`)
- `AiModelSelectionCard.svelte` sudah membaca status Pro dan mengunci model berbayar.
- `LanggananRoot.svelte` (beserta subkomponennya) dan kartu *"Sisa kuota token"* di `MetricsCardsGrid.svelte` masih memakai data statis/mock.
- `AdminDashboard.svelte` masih menampilkan `EmptyState501` pada tab `Token & Biaya` dan `Kuota & Paket`.

---

## 2. Kebijakan Paket Free vs Pro, Guardrail, & Batas Kanal

| Aspek | Paket Gratis (`gratis`) — **\$0.00** | Paket Pro (`pro`) — **\$5.00/bln** atau **\$50.00/thn** |
| :--- | :--- | :--- |
| **Primary Generator AI** | `nvidia/nemotron-3.5-lightning-free` (\$0) | Seluruh preset Pro (`gemini-2.5-flash`, `gemini-3.8-flash`, `gemini-2.5-pro`, `gpt-4o`, `qwen3.8-omni-flash`, `sonar`, dll.) |
| **Guardrail Judge (`GuardrailService`)** | **`openai/gpt-4o-mini`** (subsidi platform yang dikontrol tabel **`free_quota_policies`**, default **`$0.035/minggu`** ≈ ~85–115 chat/minggu reset Senin 00:00 lokal, atau **`is_unlimited = true`** saat masa promo) | **`openai/gpt-4o-mini`** (dihitung & memotong saldo kredit Pro `1.25x`) |
| **Jatah Kredit AI** | **Kredit Mingguan Free Dinamis dari `free_quota_policies`** (default `$0.035/minggu` atau mode **Unlimited Promo**; Main Model `nemotron-free` = `$0`) | **Included `$2.00 USD / bulan`** (reset tiap siklus 30 hari, tidak akumulasi) + Top-Up |
| **Multimodal (OCR Nota & Voice Note)** | Nonaktif | **Aktif** (sesuai kapabilitas preset selama saldo kredit > \$0.00) |
| **MCP Dokumen & Pembukuan** | Nonaktif (*Fail-Closed*) | **Aktif** (`persona === "assistant"` + `isVerifiedOwner === true` + `tier === "pro"`) |
| **Batas Kanal Aktif (`max_channels`)** | **Maks. 2 kanal (1 WhatsApp + 1 Telegram, bebas salah satu atau keduanya)** | **Maks. 2 kanal saat ini (1 WA + 1 TG); siap ekspansi hingga 5** |

### Klarifikasi & Keputusan Batas Kanal (`max_channels`)
Berdasarkan pemeriksaan arsitektur kode aktual:
- `channel_connections` (`002_tenancy.sql`) hanya memiliki `channel IN ('whatsapp', 'telegram')`.
- `list-active-channels.action.ts` mengunci 1 sesi WhatsApp per owner (`owner_<owner_id>`), `bot.controller.ts` menghapus token Telegram lama saat token baru didaftarkan, dan `get-kanal-status.action.ts` membaca tepat 1 WA + 1 TG.
- **Keputusan Resmi:** Pada arsitektur saat ini, **pengguna Paket Gratis tetap berhak menghubungkan hingga 2 kanal** (1 nomor WhatsApp dan 1 bot Telegram, bebas salah satu atau keduanya aktif bersamaan). Angka `5` pada `010_billing_plans.sql` merupakan batas ekspansi apabila kelak mendukung multi-nomor WA atau kanal baru.

---

## 2B. Tabel Khusus Kebijakan Kuota Free (`free_quota_policies`) & Mode Promo Unlimited
Agar admin dapat mengubah batas kuota akun Gratis ataupun menyalakan **promo Unlimited** secara dinamis langsung dari database (tanpa mengubah kode atau restart server):
- **Tabel Baru `free_quota_policies`:**
  - `policy_code` (unik, mis. `'default_weekly_free'`, `'promo_launch_unlimited'`), `display_name`, `promo_label`.
  - `scope_type` (`'global'` | `'owner'`) dan `owner_id` (nullable, agar admin bisa mengatur batas/promo khusus 1 tenant tertentu atau global untuk semua user Gratis).
  - `weekly_credit_usd numeric(18, 6)` (default `0.035000`), `reset_weekday` (default `1` = Senin), `exhausted_behavior` (`'pause_ai'` | `'deterministic_only'`).
  - **`is_unlimited boolean NOT NULL DEFAULT false`** + `promo_starts_at timestamptz` + `promo_ends_at timestamptz` + `is_active boolean` + `priority integer`.
  - **Prioritas Resolusi Policy Aktif:** Override milik `owner_id` aktif (dalam rentang jadwal promo) > Promo `'global'` aktif (dalam rentang `promo_starts_at..promo_ends_at`) > Default `'default_weekly_free'`.
- **Pencatatan `free_weekly_spent_usd` (Efek Perubahan Instan di Tengah Minggu):**
  - Alih-alih hanya mengunci saldo awal Senin, `credit_wallets` mencatat **`free_weekly_spent_usd`** (reset ke `0` setiap Senin 00:00 `owner.timezone`). Sisa kuota dihitung real-time: `GREATEST(0, active_policy.weekly_credit_usd - wallet.free_weekly_spent_usd)`. Jika admin menaikkan/menurunkan batas di tengah minggu, efeknya **langsung berlaku seketika** ke semua akun Gratis.
  - Saat **`is_unlimited = true`** aktif, pre-check selalu lolos (`allowed = true`), namun setiap pemakaian AI tetap dicatat `provider_cost_usd`-nya ke `token_usage_logs` & `credit_ledger` (`entry_type = 'free_promo_guardrail_usage'`) sehingga admin tetap mengetahui total biaya subsidi promo secara akurat.

---

## 2C. Kebijakan Saat Saldo Kredit Habis (`$0.00`)
1. **Akun Gratis (Kredit Mingguan Habis & Tidak Sedang Promo Unlimited):**
   - Total pemakaian `gpt-4o-mini` Guardrail + Nemotron tercatat penuh di `token_usage_logs` & `credit_ledger` (`provider_cost_usd` aktual, tanpa markup `1.25x`).
   - Saat `free_weekly_spent_usd >= active_policy.weekly_credit_usd`, sistem menjalankan `active_policy.exhausted_behavior` (default `'pause_ai'`: berhenti memanggil AI dan membalas pesan statis `$0.00` agar rahasia usaha/CoT tidak bocor tanpa Guardrail) hingga reset otomatis **Senin 00:00 (`owner.timezone`)** atau owner upgrade ke Pro.
2. **Akun Pro Aktif Namun Saldo Kredit (`included + topup`) Habis (`<= $0.00`):**
   - **Auto-Fallback Runtime ke `nemotron-free`:** `PresetResolver` dan `OwnerResolver` otomatis mengalihkan eksekusi chat ke `nvidia/nemotron-3.5-lightning-free` agar bot toko tetap merespons tanpa membebani biaya berbayar. Fitur OCR/Audio berbayar nonaktif sementara, dan Guardrail `gpt-4o-mini` dibatasi oleh plafon pengaman mingguan (`free_quota_policies`).
   - **Penguncian Pilihan Model Bot:** Pada `GET /api/owner/personalisasi/models`, `PUT /api/owner/personalisasi`, dan `AiModelSelectionCard.svelte`, seluruh model Pro dikunci (`403 CREDIT_EXHAUSTED`) dan pilihan bot terkunci ke `nemotron-free` sampai dana diisi kembali (via **top-up Midtrans oleh owner**, **reset siklus bulanan Pro**, maupun **top-up manual oleh System Admin** via `credit_ledger`).
   - **Pemulihan Otomatis Setelah Top-Up:** Preferensi `assistant_model_id` / `admin_model_id` di `bot_configs` tetap tersimpan aman (di-override di runtime saat saldo `$0.00`); begitu saldo kredit `> $0.00`, kunci model Pro otomatis terbuka kembali.

---

## 3. Skema Top-Up Kredit Dolar (USD) & Aturan Konsumsi

Tidak tersedia paket top-up \$1.00 karena biaya transaksi gateway memakan porsi persentase terlalu besar.

| Kode Paket | Harga Dasar (USD) | Kredit AI Didapat | Masa Berlaku |
| :--- | :---: | :---: | :---: |
| `credit_starter` | **\$3.00** | **\$3.00** | 90 hari |
| `credit_standard` | **\$5.00** | **\$5.00** | 90 hari |
| `credit_growth` | **\$10.00** | **\$10.50** *(bonus +\$0.50)* | 90 hari |
| `credit_scale` | **\$25.00** | **\$27.00** *(bonus +\$2.00)* | 180 hari |

### Aturan Teknis Pemotongan Saldo & 6 Pengaman Kritis (Edge Cases)
1. **Satuan Database:** Seluruh tarif model (`ai_models`), biaya AI (`token_usage_logs`), dan saldo dompet dicatat dalam **USD murni** presisi 6 desimal (`numeric(18, 6)` atau integer `micro_usd`). Konversi hardcoded `USD_TO_IDR = 16000` pada `model-sync.ts` dihapus.
2. **Usage Multiplier & Transparansi:** Setiap pemakaian AI dipotong sebesar **`provider_cost_usd × 1.25`** untuk menutup biaya payment gateway, selisih kurs, dan overhead. Ledger transaksi (`credit_ledger`) dan UI menjelaskan secara transparan bahwa tarif pemakaian sudah mencakup biaya layanan platform (`1.25x`).
3. **Prioritas Pemotongan (Atomik `FOR UPDATE`):**
   - Potong **`Included Monthly Credit ($2.00)`** milik langganan Pro terlebih dahulu.
   - Jika habis sebelum tanggal reset, potong **`Top-Up Credit`** aktif secara FIFO berdasarkan `expires_at ASC, created_at ASC`.
4. **Celah #1 — Lazy Reset `$2.00/bln` untuk Pelanggan Pro Tahunan:**
   - Pelanggan **Pro Tahunan (`$50.00 / 365 hari`)** hanya menerima webhook pembayaran 1x/tahun. Oleh karena itu `credit_wallets` menyimpan `included_cycle_start` & `included_resets_at` (setiap 30 hari selama `subscriptions.status = 'active'` dan `current_period_end > now()`).
   - Fungsi `fn_consume_credit_usd` dan endpoint `get-billing-summary` menjalankan *lazy rollover* atomik untuk me-reset `included_balance_usd = $2.00` setiap memasuki siklus 30 hari berikutnya.
5. **Celah #2 — Pembelian Top-Up Eksklusif Akun Pro Aktif:**
   - Karena user Gratis tidak dapat memakai model Pro maupun MCP dan tidak memotong saldo USD, fitur **Top-Up Kredit Dolar dikunci khusus bagi akun Pro aktif**.
   - `POST /api/billing/checkout` menolak `product_type = 'topup'` dengan **HTTP 403 (`PRO_REQUIRED`)** jika langganan Pro tidak aktif, dan UI `Langganan` mengganti tombol Top-Up untuk user Gratis menjadi CTA *"Upgrade ke Pro"*.
6. **Celah #3 — Status Saldo Top-Up Saat Pro Kedaluwarsa (`expired`):**
   - Jika langganan Pro berakhir (`current_period_end < now()`), akun turun sementara ke mode Gratis (`nemotron-free`, model Pro & MCP terkunci `TIER_INSUFFICIENT`).
   - Sisa `topup_balance_usd` yang belum melewati `expires_at` **tidak hangus** melainkan berstatus **dibekukan (*frozen*)** dan otomatis aktif kembali begitu user memperpanjang paket Pro.
7. **Celah #4 — Cakupan Seluruh Titik AI & Perlindungan Overrun Saldo Tipis:**
   - Seluruh jalur AI berbayar wajib dicek saldonya dan dipotong ke `credit_wallets` + dicatat ke `token_usage_logs`: **Generator (`DiscussionOrchestrator`)**, **Guardrail (`openai/gpt-4o-mini`)**, **Audio (`AudioTranscriber` / `gpt-4o-transcribe`)**, **Analisis Perilaku (`analyze-contact-behavior.action.ts`)**, dan **Simulasi Chat (`simulate-persona-chat.action.ts`)**.
   - Untuk mencegah race condition chat paralel saat sisa saldo tipis (`$0.001`), terapkan *hard ceiling* `max_tokens` (maks. `4.000` token/request Pro). Pada `fn_consume_credit_usd`, saldo di-**clamp ke `$0.00`** (selisih *uncollected overage* tetap dicatat di `credit_ledger` untuk audit admin) dan langsung mengunci bot ke `nemotron-free`.
8. **Celah #5 — Pengaman Fee Midtrans pada Paket Kecil (`$3.00`):**
   - Pada paket minimum `$3.00` (~Rp 56.000), biaya flat Virtual Account bank (~Rp 4.000) cukup besar dibanding QRIS (~0.7%).
   - Kebijakan checkout Midtrans: untuk paket `$3.00`, batasi kanal pembayaran default ke **QRIS / E-Wallet** (atau aktifkan VA mulai nominal `$5.00` ke atas) agar margin tetap sehat.
9. **Celah #6 — State-Machine Webhook & Anti Double-Checkout:**
   - Set parameter `expiry` Midtrans Snap secara eksplisit (**30 menit**) selaras dengan `quote_expires_at` pada `payment_history.metadata`.
   - Webhook menerapkan **monotone state guard**: status final (`settlement`/`capture`) **tidak boleh** ditimpa kembali oleh notifikasi `pending`/`expire`/`cancel` yang datang terlambat.
   - Order `pending` lama milik owner yang belum dibayar dibatalkan/di-expire sebelum menerbitkan order checkout baru.

---

## 4. Sinkronisasi Kurs USD → IDR Real-Time & Perlindungan Margin

### Mengapa Risiko Kurs Hanya Ada Saat Pembelian di Midtrans?
- Vercel AI Gateway menagih dalam **USD**, dan saldo dompet user juga disimpan dalam **USD**. Saat user memakai kreditnya, pemotongan terjadi **USD lawan USD** sehingga fluktuasi Rupiah di kemudian hari tidak menggerus nilai kredit tersebut (selama pemasukan IDR segera dikonversi/di-cover oleh deposit USD di Vercel).
- Risiko kerugian hanya muncul **saat user checkout di Midtrans (IDR → USD)** jika harga IDR statis atau terlambat mengikuti lonjakan kurs.

### Arsitektur FX Oracle (100% Gratis Tanpa API Key) & Hasil Pengujian Langsung
1. **Penyedia Kurs (Sudah Diuji Live pada 17 November 2026 — 0 API Key):**
   - **Primary:** **`https://open.er-api.com/v6/latest/USD`** — Teruji HTTP 200 (`341ms`), `IDR = 18.273,21`, update harian, **tanpa API key**.
   - **Fallback #1:** **`https://api.frankfurter.dev/v1/latest?base=USD&symbols=IDR`** — Teruji HTTP 200 (`176ms`), `IDR = 18.271`, kurs referensi resmi ECB update harian, **tanpa API key**.
   - **Fallback #2:** **`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json`** (serta mirror `https://latest.currency-api.pages.dev/v1/currencies/usd.json`) — Teruji HTTP 200 (`269–410ms`), `IDR = 18.255,55`, update harian, **tanpa API key**.
   - **Fallback Terakhir:** Kurs valid terakhir yang tersimpan di PostgreSQL `fx_rates`.
   - **Jadwal Polling:** Worker scheduler di `apps/api` menarik kurs setiap **1–4 jam** (6–24 request/hari, sangat aman dari rate-limit).
2. **Anomaly Guard & Penyimpanan:**
   - Tolak nilai kurs di luar batas wajar (`< Rp 10.000` atau `> Rp 35.000`) atau lonjakan ekstrem tiba-tiba (`> ±10%` per tarikan tanpa konfirmasi sumber cadangan); catat alert jika terjadi.
   - Simpan kurs aktif ke **Redis (`fx:usd_idr:latest`)** dan log histori ke tabel PostgreSQL **`fx_rates`**.
3. **Rumus Harga Bayar IDR (Anti-Rugi Spread Bank/Kartu & Gateway):**
   $$\text{Kurs Aplikasi} = \text{Kurs Live API} \times (1 + \text{FX Buffer \%})$$
   $$\text{Harga Bayar (IDR)} = \text{Ceil}\Big(\frac{\text{Harga Dasar USD} \times \text{Kurs Aplikasi}}{500}\Big) \times 500$$
   *(Rekomendasi `FX Buffer`: **2%** untuk menutup selisih kurs jual bank/kartu kredit saat membayar tagihan Vercel dalam USD + biaya transaksi Midtrans. Dengan kurs `Rp 18.273,21` + buffer `2%` = `Rp 18.638,67`, harga Paket Pro `$5.00` menjadi `Rp 93.500`).*
4. **Checkout Quote Lock & Expiry Pendek:**
   - Saat checkout dibuat, kunci `base_price_usd`, `fx_rate_locked`, `locked_amount_idr`, `fx_locked_at`, dan `quote_expires_at` di `payment_history.metadata`.
   - Batasi masa berlaku invoice Midtrans ke **15–30 menit** agar order tidak dibayar dengan kurs lama yang sudah berubah jauh.
   - `fn_activate_subscription(p_order_id)` memverifikasi signature Midtrans **dan** mencocokkan `gross_amount == locked_amount_idr`, lalu mengkreditkan nilai **USD murni** ke dompet user.

---

## 5. Rencana Struktur Implementasi Backend (`AGENTS.md`: 1 Berkas = 1 Operasi)

1. **Migrasi Database (`041_usd_credit_billing.sql`):**
   - Tambah `base_price_usd` & `monthly_credit_usd` pada `plans`/`plan_prices`, serta `base_price_usd`, `credit_usd_amount` pada `topup_packages`.
   - Buat tabel khusus **`free_quota_policies`** (mengatur `weekly_credit_usd` default `$0.035000`, `scope_type` global/owner, `exhausted_behavior`, serta opsi promo **`is_unlimited`** lengkap dengan `promo_starts_at`/`promo_ends_at`, `promo_label`, dan RLS `meseid_admin_ctx` penuh untuk CRUD admin).
   - Perbaiki baris langganan `'gratis'` agar `current_period_end = NULL` (berlaku selamanya, menutup bug expiry 30 hari di `auth.model.ts`).
   - Tambah tabel `credit_wallets` (termasuk `free_weekly_spent_usd` & `free_weekly_resets_at` untuk *lazy rollover* tiap Senin 00:00 zona waktu owner), `credit_ledger` (append-only audit log dengan `entry_type` lengkap untuk User & Admin termasuk `free_promo_guardrail_usage`), dan `fx_rates`.
   - Sesuaikan retensi non-PII untuk `payment_history` / `credit_ledger` saat owner menjalankan UU PDP erasure (`017_erasure.sql`) agar rekonsiliasi fiskal platform tidak ikut terhapus.
   - Ubah `ai_models` & `token_usage_logs` ke USD murni (`provider_cost_usd`, `billed_cost_usd`).
   - Tambah `fn_consume_credit_usd(...)` (memotong Pro `1.25x` atau Free weekly Guardrail `1.0x`, clamp `$0.00` + catat overage) dan perbarui `fn_activate_subscription(p_order_id)` (*Quote Lock* + menjaga `included_resets_at` saat *early renewal*).
2. **Modul `apps/api/src/modules/billing/` & `fx/`:**
   - `fx/`: fetcher `open.er-api.com` + fallback (`frankfurter.dev`, `fawazahmed0`), anomaly guard, Redis + DB sync worker (tanpa API key).
   - `billing/adapters/`: `MidtransAdapter` *fail-closed* (mengembalikan `503 PAYMENT_GATEWAY_NOT_CONFIGURED` selama key `.env` belum diisi, siap hidup otomatis begitu Sandbox key diisi).
   - `billing/actions/` & `controllers/`: `get-billing-summary`, `list-packages-live-idr`, `create-midtrans-checkout`, `handle-midtrans-webhook` (SHA-512 `timingSafeEqual` + *monotone state guard*), `list-payment-history`, `list-credit-ledger`, plus fondasi action Admin yang fleksibel (`admin-topup-wallet`, `get-admin-billing-pnl`) untuk dipakai ketika UI Admin dikerjakan setelah alur User matang.
   - `modules/bot/`: penegakan `max_channels = 2` (1 WhatsApp + 1 Telegram) untuk Gratis & Pro pada arsitektur saat ini.
3. **Chat Pipeline & Adapter (`tierPolicy` + `MeteredAiUsageCollector`):**
   - Perbarui `model-sync.ts` ke USD murni.
   - Tambahkan `tierPolicy: 'free_only' | 'paid_allowed'` pada `chatWithFallback()` (`chat-fallback.ts`) agar akun Gratis, Pro bersaldo `$0.00`, `MemoryDistiller`, dan `BookingReplyTranslator` tidak pernah diam-diam fallback ke `gpt-4o-mini`.
   - Kumpulkan `usage` seluruh pemanggil AI (`DiscussionOrchestrator`, `GuardrailService`, `AiContextVerifier`, `BookingReplyTranslator`, `AudioTranscriber` via estimasi ukuran/durasi, `AnalyzeBehavior`, `SimulateChat`) dalam 1 collector terpusat → catat ke `token_usage_logs` dan potong kredit atomik.
   - Di `PresetResolver`, `OwnerResolver`, dan `validatePresetTierAccessAction`: jika akun Pro memiliki `wallet_balance_usd <= 0`, otomatis fallback runtime ke `nemotron-free` dan kunci pemilihan model Pro (`403 CREDIT_EXHAUSTED`) hingga saldo diisi kembali.
   - Perketat `isOwner` di `chat.service.ts` baris 63.
4. **Tahapan Kerja (User Dulu, Admin UI Menyusul) & Kredensial `.env`:**
   - **Fase 1 (Backend & User UI):** DB `041`, FX Oracle, Guard `chat-fallback` + `MeteredAiUsageCollector`, Modul `billing/` & `MidtransAdapter`, serta integrasi UI `Langganan` & `Beranda`.
   - **Fase 2 (Admin UI, setelah User matang):** Menghidupkan tab `Token & Biaya` dan `Kuota & Paket` di `AdminDashboard.svelte` menggunakan action/ledger yang sudah disiapkan sejak Fase 1.
   - **Kredensial `.env`:** FX Kurs = **0 API key**; Midtrans = isi `MIDTRANS_SERVER_KEY` & `MIDTRANS_CLIENT_KEY` Sandbox saat siap uji checkout nyata (pengujian alur billing & webhook ter-signature berjalan via `bun test` lebih dulu).
