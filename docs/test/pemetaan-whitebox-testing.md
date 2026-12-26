# Pemetaan & Panduan Whitebox Testing — Proyek Meseid (Pasca Pembersihan & Standardisasi)

> **Tanggal Pembaruan:** 2026-11-27  
> **Status Suite:** **100% Bersih & Terstandardisasi** (22 berkas usang/legacy telah dihapus, 8 berkas hybrid telah dimodernisasi, dan 11 suite baru ditambahkan untuk fitur yang sebelumnya belum memiliki test case).  
> **Total Inventaris Aktif:** **144 berkas uji** / **743 test cases** (0 broken imports, 0 berkas `tahap*` lama, 0 ketergantungan Live LLM / `.env` lama).  
> **Dokumen Pendamping:** [Pemetaan Blackbox Testing](./pemetaan-blackbox-testing.md)

---

## 1. Ringkasan Eksekutif & Statistik Pasca Pembersihan

| Aplikasi & Tier | Pola Penamaan | Direktori | Jumlah Berkas | Jumlah Test Case | Kebutuhan Lingkungan |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **`apps/api` — Tier 1 (Unit Murni)** | `<fitur>.unit.test.ts` | `apps/api/tests/unit/<domain>/` | **56** | **291** | **Nol DB, Nol Jaringan** (aman dijalankan kapan saja) |
| **`apps/api` — Tier 2 (Integrasi DB/RLS)** | `<fitur>.integration.test.ts` | `apps/api/tests/integration/<domain>/` | **54** | **326** | **PostgreSQL Test Terisolasi** (Nol Live LLM) |
| **`apps/bot` — Tier 1 (Unit Murni)** | `<fitur>.test.ts` / `*.unit.test.ts` | `apps/bot/tests/<domain>/` | **16** | **73** | **Nol DB, Nol Jaringan** (Node `tsx --test`) |
| **`apps/web` — Tier 1 (UI Service & Hygiene)** | `<panel>.ui.test.ts` | `apps/web/src/panels/{admin,users}/<panel>/` | **18** | **53** | **Nol DB, Nol Jaringan** (Vitest — 100% cakupan 18 panel) |
| **TOTAL SUITE WHITEBOX AKTIF** | — | — | **144** | **743** | **100% Deterministik (0 Live LLM)** |

### Ringkasan Perubahan yang Telah Dieksekusi
- **22 berkas usang dihapus:** seluruh test legacy single-model `selected_model_id` / `ai_models`, hardcoded `Ling-3.1`, pricing IDR lama, duplikat `tahap1–tahap9`, ad-hoc Live LLM flaky, `018_onboarding_migration`, serta test hardcoded demo UUID `Jasting`.
- **8 berkas hybrid dimodernisasi:** seluruh panggilan Live LLM, mutasi `process.env.AI_PROVIDER_API_KEY` / `AI_GATEWAY_API_KEY`, dan import lintas-app (`apps/api` -> `apps/bot`) telah dihilangkan atau dipindahkan ke aplikasi asalnya.
- **11 suite Whitebox baru ditambahkan:** menutup 100% celah pada **7 User Panel Web** (`dokumen`, `keuangan`, `langganan`, `persona-bot`, `knowledge-base`, `jam-operasional`, `overview`), **2 modul backend baru** (`sync-whatsapp-groups-internal`, `fx-oracle`), serta **2 modul bot native** (`quoted_formatter_and_pacer`, `session_restore`).

---

## 2. Standar Penamaan, Format & Struktur Direktori

Seluruh test case di proyek Meseid wajib mengikuti konvensi baku berikut agar mudah dibedakan antara test aman (tanpa DB) dan test integrasi DB:

```text
apps/api/tests/
├── helpers/                         # Utilitas guard DB test terisolasi
├── unit/                            # Tier 1: *.unit.test.ts (Zero DB, Zero Live Network)
│   ├── ai/                          # Prompt engine, CoT cleaner, eval matrix, vision, web search, presets
│   ├── bot/                         # Isolasi sesi WA, logged-out sync, sync-whatsapp-groups, proteksi owner
│   ├── chat/                        # Moderasi, audio guard, bahasa, tipografi, quoted message, template safety
│   ├── documents/                   # Kwitansi & dokumen umum AI-First
│   ├── finance/                     # Seleksi bagian laporan, OAuth inkremental Google MCP
│   ├── fx/                          # FX Oracle USD/IDR, anomaly guard & pembulatan IDR
│   ├── logs/                        # Rotasi & retensi log
│   ├── owner/                       # Personalisasi moderasi, KB CRUD/media, unanswered questions, akses kanal
│   ├── scheduling/                  # Jadwal tunggal/majemuk, Memory Distiller alignment, GCal, booking, reminder
│   └── security/                    # Regresi pentest & hardening sesi
└── integration/                     # Tier 2: *.integration.test.ts (Wajib DB PostgreSQL Test Terisolasi)
    ├── admin/                       # Admin Panel Kanal 1–7
    ├── auth/                        # Auth, RBAC, profil, enkripsi & UU PDP erasure
    ├── billing/                     # Kredit USD, Pro Saldo/Unlimited, kuota harian, Midtrans, isolasi rute
    ├── bot/                         # Bot gateway, OTP, WA group sync/owner recognition, Telegram OTP
    ├── chat/                        # Inbound HTTP endpoint, compliance memori, grup E2E & moderasi DB
    ├── db/                          # Tenancy/RLS, ledger, procedures, docs_sync, reference_data, migration 042
    ├── documents/                   # Dokumen umum Fase 6 + snapshot versioning
    ├── finance/                     # Keuangan SAK EMKM Fase 1–5 + 12-bahasa
    ├── owner/                       # Beranda summary, onboarding, sub-modul owner, ekspor/hapus akun
    └── scheduling/                  # Booking 2-langkah, cleanup antrean, kebijakan kalender grup Opsi B

apps/bot/tests/
├── common/                          # Group gateway, ChatPacer, startup session auto-restore
├── logs/                            # Rotasi log bot
├── telegram/                        # Multimedia & safe HTML formatter Telegram
└── whatsapp/                        # Konflik sesi, lifecycle, group discovery, LID, quoted/formatter, Redis auth

apps/web/src/panels/
├── admin/<kanal>/<kanal>.ui.test.ts # 7/7 Panel Admin (API service + hygiene guard)
└── users/<panel>/<panel>.ui.test.ts # 11/11 Panel User (API service, utilitas & hygiene guard)
```

---

## 3. Cara Menjalankan Test Case (Panduan Praktis)

### 3.1 Menjalankan Whitebox Unit Testing (Tier 1 — Aman Tanpa Database)
Seluruh perintah berikut **100% aman** dijalankan di laptop lokal maupun CI/CD karena tidak menyentuh PostgreSQL maupun API AI eksternal:

```bash
# 1. Backend API — Unit Tests saja (55 berkas / 287 test cases, ~3 detik)
cd apps/api
NODE_ENV=test bun run test:unit
# (atau cukup `NODE_ENV=test bun test` — default script sekarang HANYA menjalankan tests/unit)

# 2. Bot Gateway — Unit Tests WhatsApp & Telegram (16 berkas / 73 test cases)
cd apps/bot
npm test
# atau: npm run test:unit

# 3. Frontend Web — Unit & Hygiene Tests seluruh 18 Panel (18 berkas / 53 test cases)
cd apps/web
npm test
# Mode watch saat pengembangan: npm run test:watch
```

### 3.2 Menjalankan Whitebox Integration Testing (`apps/api` — Tier 2 DB Terisolasi)
> **PERINGATAN KESELAMATAN:** Jangan pernah menjalankan `test:integration` terhadap database produksi (`meseid`). Selalu gunakan database scratch/test terisolasi (mis. `meseid_test`).

```bash
cd apps/api

# 1. Arahkan DATABASE_URL ke database test terisolasi
export NODE_ENV=test
export DATABASE_URL="postgres://postgres:postgres@127.0.0.1:5432/meseid_test"
export DATABASE_ADMIN_URL="postgres://postgres:postgres@127.0.0.1:5432/meseid_test"

# 2. Terapkan skema database terbaru
bun run db:migrate

# 3. Jalankan seluruh suite Integrasi DB & RLS (54 berkas / 326 test cases)
bun run test:integration

# Atau jalankan satu domain spesifik saja, misalnya:
bun test tests/integration/db
bun test tests/integration/finance
bun test tests/integration/admin
```

### 3.3 Menjalankan Satu Berkas Uji Tertentu
```bash
# Contoh di apps/api
cd apps/api && NODE_ENV=test bun test tests/unit/fx/fx_rate_oracle.unit.test.ts

# Contoh di apps/bot
cd apps/bot && npx tsx --test tests/whatsapp/quoted_formatter_and_pacer.unit.test.ts

# Contoh di apps/web
cd apps/web && npx vitest run src/panels/users/keuangan/keuangan.ui.test.ts
```

---

## 4. Daftar 11 Suite Whitebox Baru (Fitur yang Sebelumnya Belum Memiliki Test Case)

| No | Aplikasi | Berkas Baru | Test | Fitur Baru yang Ditutup |
| :---: | :---: | :--- | :---: | :--- |
| 1 | `apps/api` | [`unit/bot/sync_whatsapp_groups_internal.unit.test.ts`](../../apps/api/tests/unit/bot/sync_whatsapp_groups_internal.unit.test.ts) | 5 | Sync WhatsApp Groups Internal Action & Controller (Unit) |
| 2 | `apps/api` | [`unit/fx/fx_rate_oracle.unit.test.ts`](../../apps/api/tests/unit/fx/fx_rate_oracle.unit.test.ts) | 5 | FX Rate Oracle & IDR Locking Unit Suite |
| 3 | `apps/bot` | [`whatsapp/quoted_formatter_and_pacer.unit.test.ts`](../../apps/bot/tests/whatsapp/quoted_formatter_and_pacer.unit.test.ts) | 4 | WhatsApp Quoted Extractor, Text Formatter & ChatPacer (Unit) |
| 4 | `apps/bot` | [`common/session_restore.unit.test.ts`](../../apps/bot/tests/common/session_restore.unit.test.ts) | 2 | Bot Startup Auto-Restore Sessions (Fail-Closed Multi-Tenant) |
| 5 | `apps/web` | [`users/dokumen/dokumen.ui.test.ts`](../../apps/web/src/panels/users/dokumen/dokumen.ui.test.ts) | 3 | Dokumen Umum, Kwitansi & Workspace API Service |
| 6 | `apps/web` | [`users/keuangan/keuangan.ui.test.ts`](../../apps/web/src/panels/users/keuangan/keuangan.ui.test.ts) | 2 | Keuangan SAK EMKM API Service & Journal Display Helper |
| 7 | `apps/web` | [`users/langganan/langganan.ui.test.ts`](../../apps/web/src/panels/users/langganan/langganan.ui.test.ts) | 3 | Langganan Free/Pro, Kredit USD & Midtrans API Service |
| 8 | `apps/web` | [`users/persona-bot/persona-bot.ui.test.ts`](../../apps/web/src/panels/users/persona-bot/persona-bot.ui.test.ts) | 2 | Persona Bot Dual-AI Model Catalog Constants |
| 9 | `apps/web` | [`users/knowledge-base/knowledge-base.ui.test.ts`](../../apps/web/src/panels/users/knowledge-base/knowledge-base.ui.test.ts) | 2 | Knowledge Base, Media & Unanswered Questions API Service |
| 10 | `apps/web` | [`users/jam-operasional/jam-operasional.ui.test.ts`](../../apps/web/src/panels/users/jam-operasional/jam-operasional.ui.test.ts) | 2 | Jam Operasional Summary Util & API Service |
| 11 | `apps/web` | [`users/overview/overview.ui.test.ts`](../../apps/web/src/panels/users/overview/overview.ui.test.ts) | 2 | Overview Onboarding API & Storage Service |

---

## 5. Inventaris Lengkap Suite Aktif (144 Berkas / 743 Test Cases)

### 5.1 `apps/api` — Unit Whitebox Murni (56 Berkas / 291 Test Cases)

| No | Domain | Berkas Uji | Test | Baris | Deskripsi Suite |
| :---: | :--- | :--- | :---: | :---: | :--- |
| 1 | `ai` | [`unit/ai/ai_eval_matrix.unit.test.ts`](../../apps/api/tests/unit/ai/ai_eval_matrix.unit.test.ts) | 9 | 149 | AI Evaluation Matrix & Persona Separation Tests |
| 2 | `ai` | [`unit/ai/assistant_fallback_guardrail.unit.test.ts`](../../apps/api/tests/unit/ai/assistant_fallback_guardrail.unit.test.ts) | 7 | 197 | AI Asisten: Fallback & Guardrail Verification Tests |
| 3 | `ai` | [`unit/ai/audio_transcriber_sanitize.unit.test.ts`](../../apps/api/tests/unit/ai/audio_transcriber_sanitize.unit.test.ts) | 4 | 29 | Unit Test: sanitizeAudioMimeType |
| 4 | `ai` | [`unit/ai/circuit_breaker_cot.unit.test.ts`](../../apps/api/tests/unit/ai/circuit_breaker_cot.unit.test.ts) | 8 | 140 | Circuit Breaker & Anti-CoT Protection Tests |
| 5 | `ai` | [`unit/ai/cot_cleaner_and_guardrail_static.unit.test.ts`](../../apps/api/tests/unit/ai/cot_cleaner_and_guardrail_static.unit.test.ts) | 6 | 95 | Anti-CoT Cleaner & Static Guardrail Interception Unit Suite |
| 6 | `ai` | [`unit/ai/dual_persona_model_separation.unit.test.ts`](../../apps/api/tests/unit/ai/dual_persona_model_separation.unit.test.ts) | 5 | 72 | Unit & Integrity Tests: Dual-Persona AI Model Separation (Assistant vs Admin Toko) |
| 7 | `ai` | [`unit/ai/dynamic_prompt_engine.unit.test.ts`](../../apps/api/tests/unit/ai/dynamic_prompt_engine.unit.test.ts) | 6 | 170 | Dynamic Prompt Engine & Context Adaptation Tests |
| 8 | `ai` | [`unit/ai/extract_style_rules.unit.test.ts`](../../apps/api/tests/unit/ai/extract_style_rules.unit.test.ts) | 3 | 49 | Extract Style and Rules Regex Test |
| 9 | `ai` | [`unit/ai/next_gen_ai_presets.unit.test.ts`](../../apps/api/tests/unit/ai/next_gen_ai_presets.unit.test.ts) | 3 | 64 | Unit & Integrity Tests: Next-Gen AI Presets (Gemini 3.8 Flash & Qwen 3.8 Omni) |
| 10 | `ai` | [`unit/ai/persona_simulation_dual_config.unit.test.ts`](../../apps/api/tests/unit/ai/persona_simulation_dual_config.unit.test.ts) | 5 | 78 | Unit & Integrity Tests: Persona Bot Dual Configuration & Real AI Simulation |
| 11 | `ai` | [`unit/ai/vision_multimodal_recognition.unit.test.ts`](../../apps/api/tests/unit/ai/vision_multimodal_recognition.unit.test.ts) | 2 | 46 | Vision Multimodal AI Recognition & System Prompt Suite |
| 12 | `ai` | [`unit/ai/web_search_grounding.unit.test.ts`](../../apps/api/tests/unit/ai/web_search_grounding.unit.test.ts) | 10 | 283 | Web Search Grounding & Model Profile Alignment Tests |
| 13 | `bot` | [`unit/bot/owner_protection_multichannel.unit.test.ts`](../../apps/api/tests/unit/bot/owner_protection_multichannel.unit.test.ts) | 4 | 252 | Unit & Integrity Tests: Multi-Channel Owner Protection (WhatsApp & Telegram) |
| 14 | `bot` | [`unit/bot/sync_whatsapp_groups_internal.unit.test.ts`](../../apps/api/tests/unit/bot/sync_whatsapp_groups_internal.unit.test.ts) *(Baru)* | 5 | 126 | Sync WhatsApp Groups Internal Action & Controller (Unit) |
| 15 | `bot` | [`unit/bot/whatsapp_logged_out_sync.unit.test.ts`](../../apps/api/tests/unit/bot/whatsapp_logged_out_sync.unit.test.ts) | 3 | 59 | handleWhatsAppLoggedOutAction Unit Tests |
| 16 | `bot` | [`unit/bot/whatsapp_multitenant_session_isolation.unit.test.ts`](../../apps/api/tests/unit/bot/whatsapp_multitenant_session_isolation.unit.test.ts) | 6 | 177 | WhatsApp Multi-Tenant Session Isolation & Collision Fix Tests |
| 17 | `chat` | [`unit/chat/chat_typography_styler.unit.test.ts`](../../apps/api/tests/unit/chat/chat_typography_styler.unit.test.ts) | 5 | 73 | Chat Typography & Code Styler Unit Suite |
| 18 | `chat` | [`unit/chat/group_audio_and_logs_guard.unit.test.ts`](../../apps/api/tests/unit/chat/group_audio_and_logs_guard.unit.test.ts) | 7 | 259 | Group Guard: Moderation Logs Wrapper & Voice Note Audio Moderation |
| 19 | `chat` | [`unit/chat/inbound_quoted_message.unit.test.ts`](../../apps/api/tests/unit/chat/inbound_quoted_message.unit.test.ts) | 2 | 34 | Inbound Quoted Message Schema & Context Format Unit Suite |
| 20 | `chat` | [`unit/chat/moderation_ai_verifier.unit.test.ts`](../../apps/api/tests/unit/chat/moderation_ai_verifier.unit.test.ts) | 5 | 193 | Two-Stage Hybrid AI Moderation Verifier |
| 21 | `chat` | [`unit/chat/moderation_engine.unit.test.ts`](../../apps/api/tests/unit/chat/moderation_engine.unit.test.ts) | 5 | 71 | ContentModerator & Anti-SARA Guard Tests |
| 22 | `chat` | [`unit/chat/moderation_hardening.unit.test.ts`](../../apps/api/tests/unit/chat/moderation_hardening.unit.test.ts) | 8 | 122 | Group & Content Moderation Hardening |
| 23 | `chat` | [`unit/chat/moderation_tracking.unit.test.ts`](../../apps/api/tests/unit/chat/moderation_tracking.unit.test.ts) | 2 | 114 | Moderation Violation Tracking & Strike Counter |
| 24 | `chat` | [`unit/chat/multilingual_language_directive.unit.test.ts`](../../apps/api/tests/unit/chat/multilingual_language_directive.unit.test.ts) | 3 | 55 | Multilingual & Free-Form Language Prompt Tests (Unit) |
| 25 | `chat` | [`unit/chat/multitenant_circuit_and_kb_media.unit.test.ts`](../../apps/api/tests/unit/chat/multitenant_circuit_and_kb_media.unit.test.ts) | 6 | 167 | Multi-Tenant Hygiene, Circuit Breaker Anti-False-Positive & KB Media Prompt |
| 26 | `chat` | [`unit/chat/response_language_markdown_strict.unit.test.ts`](../../apps/api/tests/unit/chat/response_language_markdown_strict.unit.test.ts) | 5 | 79 | Fitur Bahasa Balasan: Pemisahan Markdown & Penegakan Mode Strict |
| 27 | `chat` | [`unit/chat/response_template_safety.unit.test.ts`](../../apps/api/tests/unit/chat/response_template_safety.unit.test.ts) | 2 | 31 | Response Template Safety Tests |
| 28 | `documents` | [`unit/documents/doc_receipt_ai_first.unit.test.ts`](../../apps/api/tests/unit/documents/doc_receipt_ai_first.unit.test.ts) | 6 | 138 | Kwitansi / Dokumen Umum AI-First & Schema Fixes |
| 29 | `finance` | [`unit/finance/finance_report_sections.unit.test.ts`](../../apps/api/tests/unit/finance/finance_report_sections.unit.test.ts) | 5 | 139 | Finance Query Report Selective Sections |
| 30 | `finance` | [`unit/finance/google_oauth_incremental_mcp.unit.test.ts`](../../apps/api/tests/unit/finance/google_oauth_incremental_mcp.unit.test.ts) | 7 | 176 | Fase 0 — Google OAuth Inkremental & Never Downgrade Scopes (TC-MCP-01..07) |
| 31 | `fx` | [`unit/fx/fx_rate_oracle.unit.test.ts`](../../apps/api/tests/unit/fx/fx_rate_oracle.unit.test.ts) *(Baru)* | 5 | 116 | FX Rate Oracle & IDR Locking Unit Suite |
| 32 | `logs` | [`unit/logs/log_rotation.unit.test.ts`](../../apps/api/tests/unit/logs/log_rotation.unit.test.ts) | 6 | 230 | Log Rotation & Retention Policy Suite (Monthly Files, Max 10 Limit) |
| 33 | `owner` | [`unit/owner/channel_access_behavior_profiling.unit.test.ts`](../../apps/api/tests/unit/owner/channel_access_behavior_profiling.unit.test.ts) | 8 | 141 | Unit & Integrity Tests: Channel Access Rules, Multi-Channel Blacklist & Behavioral Profiling |
| 34 | `owner` | [`unit/owner/kb_media_attachments.unit.test.ts`](../../apps/api/tests/unit/owner/kb_media_attachments.unit.test.ts) | 5 | 165 | Knowledge Base Foto & Caption AI-First |
| 35 | `owner` | [`unit/owner/knowledge_base_crud_unanswered.unit.test.ts`](../../apps/api/tests/unit/owner/knowledge_base_crud_unanswered.unit.test.ts) | 8 | 307 | Knowledge Base & Unanswered Questions: Unit & Integrity Tests |
| 36 | `owner` | [`unit/owner/personalisasi_moderation.unit.test.ts`](../../apps/api/tests/unit/owner/personalisasi_moderation.unit.test.ts) | 2 | 73 | Owner Personalisasi Moderation Fields |
| 37 | `owner` | [`unit/owner/unanswered_questions_ingestion.unit.test.ts`](../../apps/api/tests/unit/owner/unanswered_questions_ingestion.unit.test.ts) | 7 | 180 | Unanswered Questions Ingestion & AI Guard Lifecycle Tests |
| 38 | `scheduling` | [`unit/scheduling/booking_reply_markdown_translator.unit.test.ts`](../../apps/api/tests/unit/scheduling/booking_reply_markdown_translator.unit.test.ts) | 6 | 313 | Booking Reply Markdown Packs (12 World Languages) & Hybrid LLM Translator |
| 39 | `scheduling` | [`unit/scheduling/customer_booking_switch_notification.unit.test.ts`](../../apps/api/tests/unit/scheduling/customer_booking_switch_notification.unit.test.ts) | 8 | 400 | Customer Booking Switch ON/OFF & Owner Notification |
| 40 | `scheduling` | [`unit/scheduling/google_calendar_fixes.unit.test.ts`](../../apps/api/tests/unit/scheduling/google_calendar_fixes.unit.test.ts) | 7 | 246 | Google Calendar & Scheduling Audit Fixes |
| 41 | `scheduling` | [`unit/scheduling/google_sync_reminder_fixes.unit.test.ts`](../../apps/api/tests/unit/scheduling/google_sync_reminder_fixes.unit.test.ts) | 5 | 150 | Google Sync, OAuth Scope Guard & Reminder Targets |
| 42 | `scheduling` | [`unit/scheduling/group_schedule_reminder_routing.unit.test.ts`](../../apps/api/tests/unit/scheduling/group_schedule_reminder_routing.unit.test.ts) | 4 | 193 | Fix #3 Opsi B: Privasi Kalender & Routing Reminder Grup vs DM |
| 43 | `scheduling` | [`unit/scheduling/jam_operasional_evaluator.unit.test.ts`](../../apps/api/tests/unit/scheduling/jam_operasional_evaluator.unit.test.ts) | 7 | 70 | Jam Operasional & Operating Hours Evaluator Tests |
| 44 | `scheduling` | [`unit/scheduling/jam_operasional_persistence.unit.test.ts`](../../apps/api/tests/unit/scheduling/jam_operasional_persistence.unit.test.ts) | 4 | 102 | Jam Operasional Persistence, Schema, Evaluator & Prompt Context Tests |
| 45 | `scheduling` | [`unit/scheduling/nemotron_free_llm_first_schedule.unit.test.ts`](../../apps/api/tests/unit/scheduling/nemotron_free_llm_first_schedule.unit.test.ts) | 7 | 241 | Nemotron Free JSON Mode, Personalisasi Language & LLM-First Scheduling |
| 46 | `scheduling` | [`unit/scheduling/schedule_batch_and_memory_alignment.unit.test.ts`](../../apps/api/tests/unit/scheduling/schedule_batch_and_memory_alignment.unit.test.ts) | 4 | 101 | Multi-Schedule (Majemuk), Fast-Path Konfirmasi, & Memory Distiller Model Alignment |
| 47 | `scheduling` | [`unit/scheduling/schedule_duration_range.unit.test.ts`](../../apps/api/tests/unit/scheduling/schedule_duration_range.unit.test.ts) | 6 | 210 | Flexible Schedule Duration & 12-Language Time Range Resolution |
| 48 | `scheduling` | [`unit/scheduling/schedule_parser_integration.unit.test.ts`](../../apps/api/tests/unit/scheduling/schedule_parser_integration.unit.test.ts) | 6 | 98 | Schedule Integration & Parser Tests |
| 49 | `scheduling` | [`unit/scheduling/schedule_reminders_chat_worker.unit.test.ts`](../../apps/api/tests/unit/scheduling/schedule_reminders_chat_worker.unit.test.ts) | 4 | 236 | Schedule Reminders — Salutation, Chat Templates, Worker Dispatch & Security |
| 50 | `scheduling` | [`unit/scheduling/schedule_reminders_race_guard.unit.test.ts`](../../apps/api/tests/unit/scheduling/schedule_reminders_race_guard.unit.test.ts) | 2 | 174 | Schedule Reminders — Anti-Race Guard & Unchanged GCal Event Skip |
| 51 | `scheduling` | [`unit/scheduling/schedule_reminders_sync.unit.test.ts`](../../apps/api/tests/unit/scheduling/schedule_reminders_sync.unit.test.ts) | 5 | 309 | Schedule Reminders — Hybrid Sync, Tight Rule & Google Sync Protection |
| 52 | `scheduling` | [`unit/scheduling/timezone_dynamic_prompt.unit.test.ts`](../../apps/api/tests/unit/scheduling/timezone_dynamic_prompt.unit.test.ts) | 3 | 96 | Dynamic Owner Timezone Support (WIB / WITA / WIT / Global) |
| 53 | `scheduling` | [`unit/scheduling/whatsapp_schedule_intent_guard.unit.test.ts`](../../apps/api/tests/unit/scheduling/whatsapp_schedule_intent_guard.unit.test.ts) | 4 | 82 | WhatsApp Schedule Intent, Relative Time & Anti-Hallucination Guard |
| 54 | `security` | [`unit/security/security_hardening_pentest.unit.test.ts`](../../apps/api/tests/unit/security/security_hardening_pentest.unit.test.ts) | 6 | 145 | Security Hardening & Pentest Regression Suite |
| 55 | `security` | [`unit/security/session_tailscale_hardening.unit.test.ts`](../../apps/api/tests/unit/security/session_tailscale_hardening.unit.test.ts) | 4 | 85 | Tailscale-Style Session & OAuth Hardening |
| 56 | `security` | [`unit/security/spec_sync.unit.test.ts`](../../apps/api/tests/unit/security/spec_sync.unit.test.ts) | 4 | 101 | Spec-Driven & SRS Synchronization Guard (spec_sync) |

### 5.2 `apps/bot` — Unit Whitebox Murni (16 Berkas / 73 Test Cases)

| No | Domain | Berkas Uji | Test | Baris | Deskripsi Suite |
| :---: | :--- | :--- | :---: | :---: | :--- |
| 1 | `common` | [`common/group_gateway.test.ts`](../../apps/bot/tests/common/group_gateway.test.ts) | 7 | 352 | Bot Gateway Group Readiness Suite |
| 2 | `common` | [`common/session_restore.unit.test.ts`](../../apps/bot/tests/common/session_restore.unit.test.ts) *(Baru)* | 2 | 85 | Bot Startup Auto-Restore Sessions (Fail-Closed Multi-Tenant) |
| 3 | `logs` | [`logs/log_rotation.test.ts`](../../apps/bot/tests/logs/log_rotation.test.ts) | 4 | 107 | Bot Log Rotation & Retention Suite (Monthly Files, Max 10 Limit) |
| 4 | `general` | [`outbound_kb_image_caption.test.ts`](../../apps/bot/tests/outbound_kb_image_caption.test.ts) | 2 | 82 | Bot Outbound KB Image + Caption |
| 5 | `telegram` | [`telegram/multimedia_and_formatter.test.ts`](../../apps/bot/tests/telegram/multimedia_and_formatter.test.ts) | 6 | 199 | Telegram Multimedia & Safe HTML Formatter Suite |
| 6 | `whatsapp` | [`whatsapp/conflict_detection.test.ts`](../../apps/bot/tests/whatsapp/conflict_detection.test.ts) | 4 | 88 | WhatsApp Conflict Detection & Security Alert Suite |
| 7 | `whatsapp` | [`whatsapp/connection_lifecycle.test.ts`](../../apps/bot/tests/whatsapp/connection_lifecycle.test.ts) | 6 | 210 | WhatsApp Connection Lifecycle & Anti-Loop Test Suite |
| 8 | `whatsapp` | [`whatsapp/group_discovery.test.ts`](../../apps/bot/tests/whatsapp/group_discovery.test.ts) | 3 | 131 | WhatsApp Group Auto-Discovery & Owner DM Routing |
| 9 | `whatsapp` | [`whatsapp/group_outbound_jid.test.ts`](../../apps/bot/tests/whatsapp/group_outbound_jid.test.ts) | 1 | 31 | WhatsApp Group Outbound JID Resolution (TC-OPB-13) |
| 10 | `whatsapp` | [`whatsapp/image_optimizer.test.ts`](../../apps/bot/tests/whatsapp/image_optimizer.test.ts) | 3 | 62 | WhatsApp Image Optimizer Suite |
| 11 | `whatsapp` | [`whatsapp/mention_lid_resolution.test.ts`](../../apps/bot/tests/whatsapp/mention_lid_resolution.test.ts) | 5 | 234 | WhatsApp LID Resolution & Mention Tagging Suite |
| 12 | `whatsapp` | [`whatsapp/outbound_document_attachments.test.ts`](../../apps/bot/tests/whatsapp/outbound_document_attachments.test.ts) | 1 | 43 | WhatsApp Outbound Document Attachments |
| 13 | `whatsapp` | [`whatsapp/quoted_formatter_and_pacer.unit.test.ts`](../../apps/bot/tests/whatsapp/quoted_formatter_and_pacer.unit.test.ts) *(Baru)* | 4 | 105 | WhatsApp Quoted Extractor, Text Formatter & ChatPacer (Unit) |
| 14 | `whatsapp` | [`whatsapp/redis.auth.test.ts`](../../apps/bot/tests/whatsapp/redis.auth.test.ts) | 5 | 169 | Redis Auth State Adapter Suite for Baileys |
| 15 | `whatsapp` | [`whatsapp/whatsapp_reconnect_resilience.test.ts`](../../apps/bot/tests/whatsapp/whatsapp_reconnect_resilience.test.ts) | 10 | 316 | WhatsApp Auto-Reconnect Resilience & Server Unlink Detection (TC-REC-01..10) |
| 16 | `whatsapp` | [`whatsapp/whatsapp.test.ts`](../../apps/bot/tests/whatsapp/whatsapp.test.ts) | 10 | 177 | WhatsApp Module Suite (MVC + Router) |

### 5.3 `apps/web` — Unit & Hygiene Panel UI (18 Berkas / 53 Test Cases)

| No | Panel | Berkas Uji | Test | Baris | Deskripsi Suite |
| :---: | :--- | :--- | :---: | :---: | :--- |
| 1 | `admin/daftar-owner` | [`admin/daftar-owner/daftar-owner.ui.test.ts`](../../apps/web/src/panels/admin/daftar-owner/daftar-owner.ui.test.ts) | 3 | 196 | Admin Daftar Owner API Service & Hygiene Guard |
| 2 | `admin/kuota-paket` | [`admin/kuota-paket/kuota-paket.ui.test.ts`](../../apps/web/src/panels/admin/kuota-paket/kuota-paket.ui.test.ts) | 2 | 103 | Admin Kuota & Paket API Service & Hygiene Guard |
| 3 | `admin/log-error` | [`admin/log-error/log-error.ui.test.ts`](../../apps/web/src/panels/admin/log-error/log-error.ui.test.ts) | 2 | 138 | Admin Log Error & Alert API Service & Hygiene Guard |
| 4 | `admin/penangguhan-akun` | [`admin/penangguhan-akun/penangguhan-akun.ui.test.ts`](../../apps/web/src/panels/admin/penangguhan-akun/penangguhan-akun.ui.test.ts) | 2 | 98 | Admin Penangguhan Akun API Service & Hygiene Guard |
| 5 | `admin/provider-model-ai` | [`admin/provider-model-ai/provider-model-ai.ui.test.ts`](../../apps/web/src/panels/admin/provider-model-ai/provider-model-ai.ui.test.ts) | 3 | 133 | Admin Provider & Model AI Service, Templates & Hygiene Guard |
| 6 | `admin/ringkasan` | [`admin/ringkasan/ringkasan.ui.test.ts`](../../apps/web/src/panels/admin/ringkasan/ringkasan.ui.test.ts) | 3 | 126 | Admin Ringkasan API Service & Hygiene Guard |
| 7 | `admin/token-biaya` | [`admin/token-biaya/token-biaya.ui.test.ts`](../../apps/web/src/panels/admin/token-biaya/token-biaya.ui.test.ts) | 3 | 139 | Admin Token & Biaya API Service & Hygiene Guard |
| 8 | `users/beranda` | [`users/beranda/beranda.ui.test.ts`](../../apps/web/src/panels/users/beranda/beranda.ui.test.ts) | 4 | 125 | Beranda Dashboard Data Service & Zero-Template Guard |
| 9 | `users/dokumen` | [`users/dokumen/dokumen.ui.test.ts`](../../apps/web/src/panels/users/dokumen/dokumen.ui.test.ts) *(Baru)* | 3 | 92 | Dokumen Umum, Kwitansi & Workspace API Service |
| 10 | `users/jadwal` | [`users/jadwal/jadwal.ui.test.ts`](../../apps/web/src/panels/users/jadwal/jadwal.ui.test.ts) | 7 | 291 | Jadwal & Google Calendar Frontend Service |
| 11 | `users/jam-operasional` | [`users/jam-operasional/jam-operasional.ui.test.ts`](../../apps/web/src/panels/users/jam-operasional/jam-operasional.ui.test.ts) *(Baru)* | 2 | 61 | Jam Operasional Summary Util & API Service |
| 12 | `users/kanal` | [`users/kanal/moderation.ui.test.ts`](../../apps/web/src/panels/users/kanal/moderation.ui.test.ts) | 3 | 177 | Kanal Moderation UI Services & Utils |
| 13 | `users/keuangan` | [`users/keuangan/keuangan.ui.test.ts`](../../apps/web/src/panels/users/keuangan/keuangan.ui.test.ts) *(Baru)* | 2 | 86 | Keuangan SAK EMKM API Service & Journal Display Helper |
| 14 | `users/knowledge-base` | [`users/knowledge-base/knowledge-base.ui.test.ts`](../../apps/web/src/panels/users/knowledge-base/knowledge-base.ui.test.ts) *(Baru)* | 2 | 69 | Knowledge Base, Media & Unanswered Questions API Service |
| 15 | `users/langganan` | [`users/langganan/langganan.ui.test.ts`](../../apps/web/src/panels/users/langganan/langganan.ui.test.ts) *(Baru)* | 3 | 77 | Langganan Free/Pro, Kredit USD & Midtrans API Service |
| 16 | `users/overview` | [`users/overview/overview.ui.test.ts`](../../apps/web/src/panels/users/overview/overview.ui.test.ts) *(Baru)* | 2 | 74 | Overview Onboarding API & Storage Service |
| 17 | `users/pengaturan` | [`users/pengaturan/pengaturan.ui.test.ts`](../../apps/web/src/panels/users/pengaturan/pengaturan.ui.test.ts) | 5 | 155 | Pengaturan Profil Owner/Usaha, Ekspor Data & Erasure API Service |
| 18 | `users/persona-bot` | [`users/persona-bot/persona-bot.ui.test.ts`](../../apps/web/src/panels/users/persona-bot/persona-bot.ui.test.ts) *(Baru)* | 2 | 34 | Persona Bot Dual-AI Model Catalog Constants |

### 5.4 `apps/api` — Integrasi DB & RLS Terisolasi (54 Berkas / 326 Test Cases)

| No | Domain | Berkas Uji | Test | Baris | Deskripsi Suite |
| :---: | :--- | :--- | :---: | :---: | :--- |
| 1 | `admin` | [`integration/admin/admin_kanal1_ringkasan.integration.test.ts`](../../apps/api/tests/integration/admin/admin_kanal1_ringkasan.integration.test.ts) | 4 | 103 | Admin Panel Kanal 1: Ringkasan Operasional (Metadata-Only) |
| 2 | `admin` | [`integration/admin/admin_kanal2_daftar_owner.integration.test.ts`](../../apps/api/tests/integration/admin/admin_kanal2_daftar_owner.integration.test.ts) | 5 | 183 | Admin Panel Kanal 2: Daftar Owner (Metadata-Only & RLS) |
| 3 | `admin` | [`integration/admin/admin_kanal3_token_biaya.integration.test.ts`](../../apps/api/tests/integration/admin/admin_kanal3_token_biaya.integration.test.ts) | 5 | 159 | Admin Panel Kanal 3: Token & Biaya AI (Metadata-Only & RLS) |
| 4 | `admin` | [`integration/admin/admin_kanal4_provider_model_ai.integration.test.ts`](../../apps/api/tests/integration/admin/admin_kanal4_provider_model_ai.integration.test.ts) | 5 | 244 | Admin Panel Kanal 4: Provider & Model AI (Multi-Provider & Multimodal Zero-Regression) |
| 5 | `admin` | [`integration/admin/admin_kanal5_kuota_paket.integration.test.ts`](../../apps/api/tests/integration/admin/admin_kanal5_kuota_paket.integration.test.ts) | 3 | 167 | Admin Panel Kanal 5: Kuota & Paket (Edit Harga Manual + Reset Otomatis FX) |
| 6 | `admin` | [`integration/admin/admin_kanal6_log_error.integration.test.ts`](../../apps/api/tests/integration/admin/admin_kanal6_log_error.integration.test.ts) | 5 | 240 | Admin Panel Kanal 6: Log Error & Alert Operasional |
| 7 | `admin` | [`integration/admin/admin_kanal7_penangguhan_akun.integration.test.ts`](../../apps/api/tests/integration/admin/admin_kanal7_penangguhan_akun.integration.test.ts) | 4 | 231 | Admin Panel Kanal 7: Penangguhan Akun & Audit Trail |
| 8 | `ai` | [`integration/ai/ai_providers_pure_db.integration.test.ts`](../../apps/api/tests/integration/ai/ai_providers_pure_db.integration.test.ts) | 3 | 91 | Pure DB AI Providers & Dynamic Default Free Preset |
| 9 | `auth` | [`integration/auth/auth_rbac_profile_erasure.integration.test.ts`](../../apps/api/tests/integration/auth/auth_rbac_profile_erasure.integration.test.ts) | 25 | 694 | Phase 2 API & Security Test Suite (Auth, RBAC, Profile, Crypto, Erasure) |
| 10 | `billing` | [`integration/billing/billing_internal_route_isolation.integration.test.ts`](../../apps/api/tests/integration/billing/billing_internal_route_isolation.integration.test.ts) | 1 | 94 | Billing Route Hook Isolation (/api/billing vs /api/internal/*) |
| 11 | `billing` | [`integration/billing/pro_finance_documents_lock.integration.test.ts`](../../apps/api/tests/integration/billing/pro_finance_documents_lock.integration.test.ts) | 3 | 96 | Pro-Only Lock — Keuangan & Dokumen Paket Terpadu |
| 12 | `billing` | [`integration/billing/pro_modes_and_daily_quota.integration.test.ts`](../../apps/api/tests/integration/billing/pro_modes_and_daily_quota.integration.test.ts) | 2 | 162 | Pro Modes (Pro Saldo vs Pro Unlimited) & Daily Quota ($0.0100/hari) |
| 13 | `billing` | [`integration/billing/usd_billing_and_tiers.integration.test.ts`](../../apps/api/tests/integration/billing/usd_billing_and_tiers.integration.test.ts) | 5 | 443 | Free/Pro USD Credit, FX Oracle, Free Quota Policies & Midtrans Billing |
| 14 | `bot` | [`integration/bot/bot_gateway_proxy.integration.test.ts`](../../apps/api/tests/integration/bot/bot_gateway_proxy.integration.test.ts) | 3 | 87 | Bot Gateway Client & Status Proxy Routes |
| 15 | `bot` | [`integration/bot/bot_otp_verification.integration.test.ts`](../../apps/api/tests/integration/bot/bot_otp_verification.integration.test.ts) | 4 | 155 | Tahap 3: Bot OTP Service & Outbound Verification |
| 16 | `bot` | [`integration/bot/kanal_status_and_disconnect.integration.test.ts`](../../apps/api/tests/integration/bot/kanal_status_and_disconnect.integration.test.ts) | 4 | 137 | Kanal Status & Bot Disconnect Endpoints |
| 17 | `bot` | [`integration/bot/owner_phone_change_telegram_otp.integration.test.ts`](../../apps/api/tests/integration/bot/owner_phone_change_telegram_otp.integration.test.ts) | 2 | 182 | E2E Test: Owner Phone Change & Telegram Inverted OTP Access Rules |
| 18 | `bot` | [`integration/bot/telegram_inverted_otp.integration.test.ts`](../../apps/api/tests/integration/bot/telegram_inverted_otp.integration.test.ts) | 2 | 110 | Tahap 12: Telegram Inverted OTP Verification Test Suite |
| 19 | `bot` | [`integration/bot/telegram_verify_hardening.integration.test.ts`](../../apps/api/tests/integration/bot/telegram_verify_hardening.integration.test.ts) | 3 | 85 | Telegram Token Verification Hardening & Conflict Guard |
| 20 | `bot` | [`integration/bot/whatsapp_group_sync.integration.test.ts`](../../apps/api/tests/integration/bot/whatsapp_group_sync.integration.test.ts) | 4 | 148 | WhatsApp Group Auto-Discovery & Owner Whitelist Protection |
| 21 | `bot` | [`integration/bot/whatsapp_logged_out_sync.integration.test.ts`](../../apps/api/tests/integration/bot/whatsapp_logged_out_sync.integration.test.ts) | 3 | 95 | WhatsApp Logged-Out Realtime Sync & Self-Healing |
| 22 | `bot` | [`integration/bot/whatsapp_owner_recognition.integration.test.ts`](../../apps/api/tests/integration/bot/whatsapp_owner_recognition.integration.test.ts) | 8 | 189 | Verifikasi Pengenalan Nomor Owner vs Pelanggan di WhatsApp |
| 23 | `chat` | [`integration/chat/chat_compliance_memory_safety.integration.test.ts`](../../apps/api/tests/integration/chat/chat_compliance_memory_safety.integration.test.ts) | 4 | 236 | Chat Compliance: Cross-Persona Memory, Pre-LLM Safety, Empty Audit Skip & Profiler Tokens |
| 24 | `chat` | [`integration/chat/chat_inbound_endpoint.integration.test.ts`](../../apps/api/tests/integration/chat/chat_inbound_endpoint.integration.test.ts) | 4 | 236 | Chat Inbound API Integration Suite |
| 25 | `chat` | [`integration/chat/group_assistant_schedule_routing.integration.test.ts`](../../apps/api/tests/integration/chat/group_assistant_schedule_routing.integration.test.ts) | 4 | 246 | Fix #3 Opsi B: Hak Role Asisten, Media, Memori, & Isolasi Draf Grup |
| 26 | `chat` | [`integration/chat/group_moderation_pipeline.integration.test.ts`](../../apps/api/tests/integration/chat/group_moderation_pipeline.integration.test.ts) | 2 | 76 | Group Auto-Moderation & Supergroup Pipeline Tests |
| 27 | `chat` | [`integration/chat/group_pipeline_e2e.integration.test.ts`](../../apps/api/tests/integration/chat/group_pipeline_e2e.integration.test.ts) | 7 | 397 | Group Pipeline End-to-End Verification (Isolated Test DB) |
| 28 | `chat` | [`integration/chat/group_schedule_db_e2e.integration.test.ts`](../../apps/api/tests/integration/chat/group_schedule_db_e2e.integration.test.ts) | 1 | 257 | Fix #3 Opsi B Real PostgreSQL + RLS E2E (Group Schedule & Reminder Routing) |
| 29 | `chat` | [`integration/chat/modular_pipeline_facade.integration.test.ts`](../../apps/api/tests/integration/chat/modular_pipeline_facade.integration.test.ts) | 6 | 164 | Modular AI Adapter & Chat Pipeline Facade Integration Suite |
| 30 | `db` | [`integration/db/docs_sync.integration.test.ts`](../../apps/api/tests/integration/db/docs_sync.integration.test.ts) | 7 | 134 | Documentation Synchronization Verification (docs_sync.test.ts) |
| 31 | `db` | [`integration/db/finance_core_ledger.integration.test.ts`](../../apps/api/tests/integration/db/finance_core_ledger.integration.test.ts) | 18 | 626 | Part B: Finance Core (Jurnal Umum, Buku Besar, Neraca Saldo, Buku Kas, Buku Pembantu) |
| 32 | `db` | [`integration/db/finance_mcp_bindings_rls.integration.test.ts`](../../apps/api/tests/integration/db/finance_mcp_bindings_rls.integration.test.ts) | 1 | 111 | Fase 0 — Migration 042 Schema & Multi-Tenant RLS Verification (Isolated Test DB) |
| 33 | `db` | [`integration/db/quotas_docs_scheduling_admin.integration.test.ts`](../../apps/api/tests/integration/db/quotas_docs_scheduling_admin.integration.test.ts) | 27 | 776 | Part C: AI Usage, Quotas/Billing, Documents, Scheduling, Ingestion, Ops & Admin |
| 34 | `db` | [`integration/db/reference_data_and_context.integration.test.ts`](../../apps/api/tests/integration/db/reference_data_and_context.integration.test.ts) | 4 | 125 | Reference Data Check & withContext Helper Integration Suite |
| 35 | `db` | [`integration/db/security_definer_and_procedures.integration.test.ts`](../../apps/api/tests/integration/db/security_definer_and_procedures.integration.test.ts) | 30 | 940 | FOLLOW-UP 2: Security Definer Guards, Billing, Erasure, Ledger & Procedures |
| 36 | `db` | [`integration/db/security_fixes_rls.integration.test.ts`](../../apps/api/tests/integration/db/security_fixes_rls.integration.test.ts) | 27 | 775 | Security Fixes A through F & Tenant Data Protection Verification |
| 37 | `db` | [`integration/db/tenancy_roles_rls.integration.test.ts`](../../apps/api/tests/integration/db/tenancy_roles_rls.integration.test.ts) | 20 | 502 | Part A: Database Tenancy, Roles, RLS & Identity Foundation |
| 38 | `documents` | [`integration/documents/general_docs_fase6.integration.test.ts`](../../apps/api/tests/integration/documents/general_docs_fase6.integration.test.ts) | 3 | 387 | Fase 6 — General Business Documents, Snapshot Versioning, Redis Lock & Inbound Parser |
| 39 | `finance` | [`integration/finance/finance_12lang_templates.integration.test.ts`](../../apps/api/tests/integration/finance/finance_12lang_templates.integration.test.ts) | 3 | 252 | Finance MCP Confirmation Templates (12 World Languages & Hybrid Translator Parity) |
| 40 | `finance` | [`integration/finance/finance_core_fase2.integration.test.ts`](../../apps/api/tests/integration/finance/finance_core_fase2.integration.test.ts) | 4 | 295 | Fase 2 — CRUD Keuangan SAK EMKM, Subledger, Aset Tetap, Laporan, & RLS |
| 41 | `finance` | [`integration/finance/finance_export_fase4.integration.test.ts`](../../apps/api/tests/integration/finance/finance_export_fase4.integration.test.ts) | 6 | 363 | Fase 4 — Ekspor PDF (4 Skala), Excel (15 Tab), Pusat Arsip & Versi v1/v2 |
| 42 | `finance` | [`integration/finance/finance_mcp_fase5.integration.test.ts`](../../apps/api/tests/integration/finance/finance_mcp_fase5.integration.test.ts) | 3 | 817 | Fase 5 — AI MCP 7 Tools, Dynamic Skills, 3-Key Auth Gate, OCR & Disambiguasi |
| 43 | `finance` | [`integration/finance/finance_ripple_resync_fase3.integration.test.ts`](../../apps/api/tests/integration/finance/finance_ripple_resync_fase3.integration.test.ts) | 2 | 222 | Fase 3B — Debounce Ripple Sync, Redis Lock, Trashed Guard & Self-Healing Resync |
| 44 | `finance` | [`integration/finance/finance_sync_fase3.integration.test.ts`](../../apps/api/tests/integration/finance/finance_sync_fase3.integration.test.ts) | 2 | 371 | Fase 3 — Row Tracking, Ripple Sync, Redis Lock, Anti-#REF! & Self-Healing |
| 45 | `finance` | [`integration/finance/finance_workspace_fase1.integration.test.ts`](../../apps/api/tests/integration/finance/finance_workspace_fase1.integration.test.ts) | 6 | 396 | Fase 1 — Google Workspace Adapter, Blueprints 01-05 & Pre-Flight Sync |
| 46 | `owner` | [`integration/owner/beranda_summary_api.integration.test.ts`](../../apps/api/tests/integration/owner/beranda_summary_api.integration.test.ts) | 2 | 47 | Beranda Summary Endpoint & Aggregation Tests |
| 47 | `owner` | [`integration/owner/bot_identity_prompt_injection.integration.test.ts`](../../apps/api/tests/integration/owner/bot_identity_prompt_injection.integration.test.ts) | 1 | 24 | Verifikasi Injeksi Identitas Nama Bot ke Konfigurasi Prompt |
| 48 | `owner` | [`integration/owner/onboarding_detail_prefill.integration.test.ts`](../../apps/api/tests/integration/owner/onboarding_detail_prefill.integration.test.ts) | 2 | 68 | Tahap 11: Onboarding Detail & Pre-fill Architecture Test Suite |
| 49 | `owner` | [`integration/owner/onboarding_first_login_offer.integration.test.ts`](../../apps/api/tests/integration/owner/onboarding_first_login_offer.integration.test.ts) | 3 | 175 | Onboarding First-Time Gmail Offer & Dashboard Landing |
| 50 | `owner` | [`integration/owner/owner_submodules.integration.test.ts`](../../apps/api/tests/integration/owner/owner_submodules.integration.test.ts) | 9 | 285 | Tahap 2: Decomposed Owner Sub-modules (profile, personalisasi, kb, onboarding) |
| 51 | `owner` | [`integration/owner/pengaturan_profile_export_erasure.integration.test.ts`](../../apps/api/tests/integration/owner/pengaturan_profile_export_erasure.integration.test.ts) | 3 | 172 | Pengaturan Owner: Profil Owner/Usaha, Ekspor Data UU PDP (.zip), & Penghapusan Akun |
| 52 | `scheduling` | [`integration/scheduling/booking_queue_cleanup.integration.test.ts`](../../apps/api/tests/integration/scheduling/booking_queue_cleanup.integration.test.ts) | 2 | 110 | Booking Queue Delete & Cleanup Actions |
| 53 | `scheduling` | [`integration/scheduling/customer_booking_2step.integration.test.ts`](../../apps/api/tests/integration/scheduling/customer_booking_2step.integration.test.ts) | 5 | 354 | Customer Booking 2-Langkah (Admin), Saklar ON/OFF UI & Recurrence Guard |
| 54 | `scheduling` | [`integration/scheduling/group_calendar_policy.integration.test.ts`](../../apps/api/tests/integration/scheduling/group_calendar_policy.integration.test.ts) | 5 | 272 | Group Google Calendar Policy (Opsi B: Blocked di Admin, Active di Assistant) |
