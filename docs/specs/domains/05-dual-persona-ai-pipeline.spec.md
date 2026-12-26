# Spesifikasi Domain 05: Dual Persona AI, Model Presets & Pipeline Percakapan

> **Dokumen:** `docs/specs/domains/05-dual-persona-ai-pipeline.spec.md`  
> **Cakupan Requirement:** `FR-07` (Dual Persona, Model Presets, Bahasa & Simulasi), `FR-08` (Interaksi Chat End-to-End, Debounce, Quoted Reply, Multimodal, Jam Operasional)  
> **Aktor:** `ACT-02` (Owner Free), `ACT-03` (Owner Pro), `ACT-04` (Pelanggan Umum), `ACT-05` (Anggota Grup)

---

## 1. Ringkasan Domain & Aturan Bisnis Mutlak (*Invariants*)

Domain ini mengatur konfigurasi ganda persona (**Asisten Pemilik** vs **Admin Toko**), resolusi model AI dari database murni (`ai_providers` + `ai_model_presets`), penyelarasan model **AI Memory Distiller**, mesin prompt multibahasa, pemrosesan multimedia (Voice Note & Vision), web search grounding, serta pemformatan balasan aman lintas kanal.

**Invariants:**
- Pemilihan model Asisten Pemilik (`assistant_model_id`) dan Admin Toko (`admin_model_id`) tersimpan dan berjalan independen.
- **Memory Distiller Model Alignment:** Ketika merangkum riwayat percakapan panjang (> 15–20 giliran), `MemoryWindowReader` wajib memakai model dan `providerConfig` yang **sama persis** dengan preset aktif persona terkait (bukan hardcoded ke Nemotron atau Ling-3.1) dan dieksekusi di luar transaksi DB.
- Akun paket Free hanya dapat memilih preset bertier `free`; upaya memilih preset `pro` ditolak (`HTTP 403`).
- Persona `admin` (Pelanggan) dilarang mengakses *web search grounding* maupun mengeksekusi transaksi/MCP; output `transaction`, `transactions`, dan `finance_mcp` wajib dibuang di level extractor.

---

## 2. Kebutuhan Fungsional (`FR-07` & `FR-08`) — Format EARS

| ID | Pernyataan Kebutuhan (EARS) | Prioritas |
| :--- | :--- | :---: |
| `FR-07.1` | `WHEN` Owner Pro menyimpan konfigurasi Dual Persona (`PUT /api/owner/personalisasi`), `THE SYSTEM SHALL` menyimpan nama bot, gaya bicara, aturan khusus, bahasa balasan, dan `preset_code`/model secara terpisah untuk Asisten Pemilik dan Admin Toko. | `P2` |
| `FR-07.2` | `IF` Owner berstatus Free mencoba memilih preset model bertier `pro` melalui UI maupun `PUT /api/owner/personalisasi`, `THEN THE SYSTEM SHALL` menolak permintaan dengan `HTTP 403 Forbidden` dan menandai `is_accessible = false` pada `GET /api/owner/personalisasi/models`. | `P1` |
| `FR-07.3` | `WHILE` `responseLanguage` bernilai kosong atau `'auto'`, `THE SYSTEM SHALL` menyuntikkan direktif *Auto-Mirroring* sehingga bot membalas dalam bahasa yang sama persis dengan pesan penanya; `WHILE` Owner menetapkan bahasa khusus/Mode Strict, `THE SYSTEM SHALL` mengunci bahasa balasan ke definisi Owner tersebut. | `P2` |
| `FR-07.4` | `WHEN` Owner menjalankan simulasi di tab **Persona Bot** (`POST /api/owner/personalisasi/simulate`), `THE SYSTEM SHALL` mengeksekusi prompt sesuai persona yang dipilih (`assistant` vs `admin`), KB, dan preset model terkait tanpa mengirim pesan keluar ke WhatsApp/Telegram. | `P2` |
| `FR-07.5` | `WHERE` preset aktif memiliki `supports_web_search = true` dan persona adalah `assistant`, `THE SYSTEM SHALL` mengaktifkan instruksi pencarian web real-time dan meneruskan konfigurasi tool pencarian (`vercel:perplexity_search` / override) ke gateway AI. | `P2` |
| `FR-08.1` | `WHEN` pengirim mengirimkan beberapa pesan pendek beruntun dalam jendela debounce, `THE SYSTEM SHALL` menggabungkan pesan pada `ChatPacer` (`15–20 detik`, terpisah DM vs Grup) dan mengirimkan satu balasan utuh yang terformat rapi. | `P2` |
| `FR-08.2` | `WHEN` pengguna membalas/mengutip pesan sebelumnya (*Reply / Quoted Message* teks, extendedText, atau caption gambar), `THE SYSTEM SHALL` mengekstrak `quoted_text` melalui `QuotedMessageExtractor` dan menyuntikkan format `[Membalas pesan]: "..."` ke konteks AI. | `P2` |
| `FR-08.3` | `WHEN` pengguna mengirim **Voice Note** atau **Foto** pada model yang mendukung audio/vision, `THE SYSTEM SHALL` menormalisasi MIME audio (`sanitizeAudioMimeType`), mentranskripsikan suara melalui `AudioTranscriber` (kredensial Pure DB), atau meneruskan gambar terkompresi (`ImageOptimizer`) ke VLM. | `P2` |
| `FR-08.4` | `WHEN` Pelanggan menghubungi bot di luar jam operasional atau pada hari pengecualian/libur yang diatur pada `PUT /api/owner/jam-operasional`, `THE SYSTEM SHALL` mengevaluasi status buka/tutup sesuai zona waktu Owner dan menyampaikan informasi toko tutup beserta jadwal buka berikutnya. | `P2` |
| `FR-08.5` | `WHEN` riwayat percakapan melebihi batas jendela pendek, `THE SYSTEM SHALL` meringkas memori menggunakan model preset aktif di luar transaksi DB, membersihkan seluruh artefak CoT (`<think>`, monolog Inggris, JSON mentah) lewat `AiCotCleaner` + Guardrail, serta memformat tipografi khusus WhatsApp (`*bold*`, compact list, blok kode utuh) dan HTML aman Telegram. | `P2` |
| `FR-08.6` | `THE SYSTEM SHALL` mengisolasi riwayat percakapan (`conversation_messages`), memori, dan konteks bot berdasarkan 6 lapis (`owner_id`, `channel`, `chat_id`, `sender_id`, `persona`, `thread`) sehingga percakapan Owner A dan Owner B tidak pernah tercampur. | `P1` |

---

## 3. Kontrak Antarmuka

- **HTTP Endpoints (`apps/api`):**
  - Personalisasi: `GET /api/owner/personalisasi/models`, `GET /api/owner/personalisasi`, `PUT /api/owner/personalisasi`, `POST /api/owner/personalisasi/simulate`
  - Jam Operasional: `GET /api/owner/jam-operasional`, `PUT /api/owner/jam-operasional`
  - Chat Inbound: `POST /api/chat/inbound`
- **Database (`PostgreSQL`):**
  - Tabel: `bot_configs`, `ai_providers`, `ai_model_presets`, `inbound_messages`, `conversation_messages`, `chat_logs`
- **UI Panels (`apps/web`):**
  - [`apps/web/src/panels/users/persona-bot/`](../../../apps/web/src/panels/users/persona-bot/)
  - [`apps/web/src/panels/users/jam-operasional/`](../../../apps/web/src/panels/users/jam-operasional/)

---

## 4. Transisi Status & Kasus Batas
- Strict No-Fallback Mode: saat model utama gagal pada mode ketat (`disableFallback = true`), sistem melakukan tepat 1 percobaan lalu melempar error terstruktur (tidak diam-diam membalas template sapaan kosong `"Halo! Ada yang bisa kami bantu?"`).
- Rentang harga bertanda minus (`Rp 1.500.000 - Rp 10.000.000`) dan operator `**` di dalam inline/block code wajib tetap utuh saat diformat `ChatStylerFormatter` & `WhatsAppTextFormatter`.

---

## 5. Pemetaan Verifikasi
- **Whitebox Unit & Integration:**
  - [`dual_persona_model_separation.unit.test.ts`](../../../apps/api/tests/unit/ai/dual_persona_model_separation.unit.test.ts), [`next_gen_ai_presets.unit.test.ts`](../../../apps/api/tests/unit/ai/next_gen_ai_presets.unit.test.ts), [`persona_simulation_dual_config.unit.test.ts`](../../../apps/api/tests/unit/ai/persona_simulation_dual_config.unit.test.ts), [`dynamic_prompt_engine.unit.test.ts`](../../../apps/api/tests/unit/ai/dynamic_prompt_engine.unit.test.ts), [`ai_eval_matrix.unit.test.ts`](../../../apps/api/tests/unit/ai/ai_eval_matrix.unit.test.ts)
  - [`assistant_fallback_guardrail.unit.test.ts`](../../../apps/api/tests/unit/ai/assistant_fallback_guardrail.unit.test.ts), [`circuit_breaker_cot.unit.test.ts`](../../../apps/api/tests/unit/ai/circuit_breaker_cot.unit.test.ts), [`cot_cleaner_and_guardrail_static.unit.test.ts`](../../../apps/api/tests/unit/ai/cot_cleaner_and_guardrail_static.unit.test.ts), [`web_search_grounding.unit.test.ts`](../../../apps/api/tests/unit/ai/web_search_grounding.unit.test.ts), [`vision_multimodal_recognition.unit.test.ts`](../../../apps/api/tests/unit/ai/vision_multimodal_recognition.unit.test.ts), [`audio_transcriber_sanitize.unit.test.ts`](../../../apps/api/tests/unit/ai/audio_transcriber_sanitize.unit.test.ts), [`extract_style_rules.unit.test.ts`](../../../apps/api/tests/unit/ai/extract_style_rules.unit.test.ts)
  - [`chat_typography_styler.unit.test.ts`](../../../apps/api/tests/unit/chat/chat_typography_styler.unit.test.ts), [`inbound_quoted_message.unit.test.ts`](../../../apps/api/tests/unit/chat/inbound_quoted_message.unit.test.ts), [`multilingual_language_directive.unit.test.ts`](../../../apps/api/tests/unit/chat/multilingual_language_directive.unit.test.ts), [`response_language_markdown_strict.unit.test.ts`](../../../apps/api/tests/unit/chat/response_language_markdown_strict.unit.test.ts), [`response_template_safety.unit.test.ts`](../../../apps/api/tests/unit/chat/response_template_safety.unit.test.ts)
  - [`jam_operasional_evaluator.unit.test.ts`](../../../apps/api/tests/unit/scheduling/jam_operasional_evaluator.unit.test.ts), [`jam_operasional_persistence.unit.test.ts`](../../../apps/api/tests/unit/scheduling/jam_operasional_persistence.unit.test.ts), [`timezone_dynamic_prompt.unit.test.ts`](../../../apps/api/tests/unit/scheduling/timezone_dynamic_prompt.unit.test.ts)
  - Integration: [`ai_providers_pure_db.integration.test.ts`](../../../apps/api/tests/integration/ai/ai_providers_pure_db.integration.test.ts), [`chat_compliance_memory_safety.integration.test.ts`](../../../apps/api/tests/integration/chat/chat_compliance_memory_safety.integration.test.ts), [`chat_inbound_endpoint.integration.test.ts`](../../../apps/api/tests/integration/chat/chat_inbound_endpoint.integration.test.ts), [`modular_pipeline_facade.integration.test.ts`](../../../apps/api/tests/integration/chat/modular_pipeline_facade.integration.test.ts), [`bot_identity_prompt_injection.integration.test.ts`](../../../apps/api/tests/integration/owner/bot_identity_prompt_injection.integration.test.ts)
  - Bot & Web: [`quoted_formatter_and_pacer.unit.test.ts`](../../../apps/bot/tests/whatsapp/quoted_formatter_and_pacer.unit.test.ts), [`multimedia_and_formatter.test.ts`](../../../apps/bot/tests/telegram/multimedia_and_formatter.test.ts), [`image_optimizer.test.ts`](../../../apps/bot/tests/whatsapp/image_optimizer.test.ts), [`persona-bot.ui.test.ts`](../../../apps/web/src/panels/users/persona-bot/persona-bot.ui.test.ts), [`jam-operasional.ui.test.ts`](../../../apps/web/src/panels/users/jam-operasional/jam-operasional.ui.test.ts)
- **Blackbox Scenarios:** `BB-07.1`, `BB-07.2`, `BB-07.3`, `BB-07.4`, `BB-07.5`, `BB-08.1`, `BB-08.2`, `BB-08.3`, `BB-08.4`, `BB-08.5`, `BB-08.6`
