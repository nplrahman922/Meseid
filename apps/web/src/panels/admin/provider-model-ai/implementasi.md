# Blueprint Kanal Admin 4: Provider & Model AI (`provider-model-ai`)

Kanal baru khusus manajemen infrastruktur AI Multi-Platform. Memungkinkan Admin mendaftarkan API Key dari berbagai penyedia selain Vercel AI Gateway (**OpenAI**, **Hugging Face**, **OpenRouter**, **Groq**, **Google Gemini Direct**, **DeepSeek**, maupun **Custom OpenAI-Compatible**), serta menambah/mengatur **model Gratis maupun Pro** beserta parameter token dan target penggunanya (Asisten Owner / Admin Toko).

---

## 1. Fitur Frontend (`apps/web/src/panels/admin/provider-model-ai/`)

### Struktur Berkas
```text
apps/web/src/panels/admin/provider-model-ai/
├── implementasi.md
├── provider-model-ai.types.ts
├── provider-model-ai-api.service.ts
├── ProviderModelAiRoot.svelte
└── components/
    ├── AiProvidersSection.svelte       # Daftar provider terdaftar, badge status koneksi, tombol Test Koneksi & Sync
    ├── AddEditProviderModal.svelte     # Form tambah/edit API AI (pilih platform, Base URL auto-fill, input API Key terenkripsi)
    ├── AiPresetsCatalogCard.svelte     # Tabel preset model Owner/Admin (Free & Pro), toggle aktif/nonaktif, tombol Uji Prompt
    └── AddEditModelPresetModal.svelte  # Form konfigurasi model: pilih provider, tier (Free/Pro), target persona, parameter token & tarif
```

### Rincian Fitur Antarmuka

#### A. Manajemen Platform & API Key AI (`AiProvidersSection.svelte` + `AddEditProviderModal.svelte`)
1. **Template Platform Bawaan (Auto-fill Base URL, dapat diedit):**
   - `Vercel AI Gateway` (default bawaan sistem `.env` atau key DB)
   - `OpenAI` (`https://api.openai.com/v1`)
   - `Hugging Face Inference Router` (`https://router.huggingface.co/v1`)
   - `OpenRouter` (`https://openrouter.ai/api/v1`)
   - `Groq` (`https://api.groq.com/openai/v1`)
   - `Google Gemini (OpenAI-Compat)` (`https://generativelanguage.googleapis.com/v1beta/openai`)
   - `Custom OpenAI-Compatible` (Ollama / vLLM / LiteLLM / Fireworks)
2. **Keamanan Tampilan Key:**
   - Input `API Key` bertipe password saat entry baru/rotasi; setelah tersimpan hanya tampil masking hint (mis. `hf_••••a91c`). Kosongkan kolom key saat mode edit jika tidak ingin mengganti key lama.
3. **Uji Koneksi & Penarikan Daftar Model:**
   - Tombol **Uji Koneksi** mengirim test request ke provider melalui backend dan memperbarui status `healthy` / `error` + latensi.
   - Tombol **Tarik Daftar Model** mengambil model tersedia (`/models`) sebagai saran dropdown `model_id` (Admin tetap dapat mengetik manual `model_id` khusus, misalnya format Hugging Face `Qwen/Qwen2.5-72B-Instruct:hf-inference`).

#### B. Penambahan Model & Pengaturan Parameter Token (`AiPresetsCatalogCard.svelte` + `AddEditModelPresetModal.svelte`)
1. **Target Paket & Peran Pengguna:**
   - **Tier Akses (`tier_required`):**
     - `Gratis (free)`: Muncul dan bisa dipilih oleh **semua Owner** (baik akun Gratis maupun Pro).
     - `Pro (pro)`: Hanya dapat digunakan oleh **User / Owner Pro** dengan saldo kredit mencukupi atau mode `Pro Unlimited`.
   - **Target Persona (`allowed_personas`):**
     - `Semua (Asisten Owner & Admin Toko)`
     - `Khusus Asisten (Owner)`
     - `Khusus Admin (Pelanggan Toko)`
2. **Parameter Token & Runtime (Kontrol Khusus Admin):**
   - `max_tokens`: Batas maksimum token output per respons (mis. `2048`, `4096`, `8000`).
   - `max_input_tokens`: Pagu maksimum token konteks/riwayat yang dikirim ke model (penting untuk model gratis dengan *context window* kecil atau untuk menekan biaya).
   - `temperature` (`0.00–1.00`), `top_p` (`0.10–1.00`), `timeout_ms` (`5000–90000` ms).
   - `system_prompt_style`: `strict_json` atau `few_shot_markdown`.
   - `strip_thinking_tags`: Bersihkan tag `<think>...</think>` untuk model reasoning (mis. Qwen/DeepSeek/Nemotron).
   - **Kapabilitas Fitur:** `supports_vision`, `supports_audio`, `supports_web_search`, `supports_reasoning`.
   - **Model Fallback (`fallback_model_id`):** Cadangan otomatis bila provider eksternal terkena rate-limit.
3. **Tarif Biaya Token (`ai_models`):**
   - `price_input_per_1m` & `price_output_per_1m` (USD): Disetel `0` untuk model Gratis agar pemakaian tidak memotong kuota dolar pengguna di luar kebijakan `free_quota_policies`, atau disetel tarif riil untuk model Pro agar pemotongan dompet akurat.
4. **Uji Prompt Langsung (Sandbox Admin):**
   - Tombol **Test Model** untuk mengirim 1 pesan contoh dengan `max_tokens` dan `temperature` terpilih dan melihat output JSON + latensi sebelum saklar `is_active` dinyalakan ke pelanggan.

---

## 2. Fitur Backend (`apps/api`)

### A. Perubahan Database (Migrasi SQL Baru)
1. **Tabel `ai_providers`:**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `provider_code text UNIQUE NOT NULL` (mis. `openai-main`, `hf-router`)
   - `display_name text NOT NULL`
   - `driver_type text NOT NULL CHECK (driver_type IN ('vercel_gateway', 'openai_compatible', 'huggingface_router'))`
   - `base_url text NOT NULL`
   - `api_key_enc bytea` *(dienkripsi AES-256-GCM via `encryptBytes`)*
   - `api_key_hint text` *(mis. `sk-••••89ab`)*
   - `extra_headers jsonb NOT NULL DEFAULT '{}'::jsonb`
   - `is_active boolean NOT NULL DEFAULT true`
   - `last_tested_at timestamptz`, `last_test_status text`, `last_test_latency_ms integer`, `last_test_error text`
   - `created_at`, `updated_at`
   - **RLS & Grant:** Akses manajemen hanya untuk `meseid_admin_ctx` & baca runtime oleh `meseid_system_ctx` (role `meseid_owner_ctx` **ditolak total** membaca `ai_providers`).
2. **Ekstensi `ai_model_presets` ([023_create_ai_model_presets.sql](../../../../../apps/api/src/db/migrations/023_create_ai_model_presets.sql)):**
   - Tambahkan kolom:
     - `provider_id uuid REFERENCES ai_providers(id) ON DELETE SET NULL` *(null = pakai default Vercel AI Gateway di `.env`)*
     - `max_input_tokens integer NOT NULL DEFAULT 16000`
     - `timeout_ms integer NOT NULL DEFAULT 60000`
     - `allowed_personas text NOT NULL DEFAULT 'both' CHECK (allowed_personas IN ('both', 'assistant', 'admin'))`

### B. Integrasi Runtime Chat & Personalisasi
1. **[preset-resolver.ts](../../../../../apps/api/src/modules/chat/pipeline/preset-resolver.ts):**
   - `PresetResolver.resolveRuntimePreset()` ikut melakukan `LEFT JOIN ai_providers` (dalam `withSystemContext`) untuk menyertakan `base_url`, `api_key_enc` (didekripsi in-memory saat eksekusi saja), `extra_headers`, `max_tokens`, `max_input_tokens`, dan `timeout_ms`, serta memfilter `allowed_personas` bila diperlukan.
2. **[gateway-client.ts](../../../../../apps/api/src/adapters/ai/client/gateway-client.ts):**
   - `executeChatCompletion()` menerima konfigurasi dinamis `baseUrl`, `apiKey`, dan `extraHeaders` dari preset yang dipilih Owner; jika `provider_id` kosong tetap fallback ke `env.AI_GATEWAY_URL` + `env.AI_PROVIDER_API_KEY`.
3. **[get-available-models.controller.ts](../../../../../apps/api/src/modules/owner/personalisasi/controllers/get-available-models.controller.ts):**
   - Hanya menampilkan preset aktif (`ai_model_presets.is_active = true`) yang provider-nya aktif (`provider_id IS NULL OR ai_providers.is_active = true`), beserta badge `Gratis` / `Pro`.

### C. Struktur Berkas & Endpoint Admin Baru
```text
apps/api/src/modules/admin/ai-platform/
├── ai-platform.types.ts
├── actions/
│   ├── list-ai-providers.action.ts
│   ├── upsert-ai-provider.action.ts       # Enkripsi key AES-256-GCM + log ke admin_audit_log
│   ├── test-ai-provider.action.ts         # Panggil GET /models atau test completion ringan
│   ├── discover-provider-models.action.ts # Tarik daftar model tersedia dari provider
│   ├── list-admin-presets.action.ts
│   ├── upsert-admin-preset.action.ts      # Sinkron ke ai_model_presets & ai_models + validasi token params + audit log
│   ├── toggle-admin-preset.action.ts
│   └── test-admin-preset.action.ts        # Uji 1 prompt dengan parameter token model terpilih
└── controllers/
    └── ... (1 controller per aksi sesuai AGENTS.md)
```

### Daftar Endpoint Baru (di bawah `requireAdmin` [admin.ts](../../../../../apps/api/src/routes/admin.ts))
- `GET /api/admin/ai/providers`
- `POST /api/admin/ai/providers` / `PUT /api/admin/ai/providers/:id`
- `PATCH /api/admin/ai/providers/:id/toggle`
- `POST /api/admin/ai/providers/:id/test`
- `POST /api/admin/ai/providers/:id/discover-models`
- `GET /api/admin/ai/presets`
- `POST /api/admin/ai/presets` / `PUT /api/admin/ai/presets/:id`
- `PATCH /api/admin/ai/presets/:id/toggle`
- `POST /api/admin/ai/presets/:id/test`
- `DELETE /api/admin/ai/presets/:id` *(non-destructive/soft-guard bila masih dipakai `bot_configs`)*
