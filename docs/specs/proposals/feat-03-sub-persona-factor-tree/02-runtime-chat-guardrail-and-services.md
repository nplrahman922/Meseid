# Sub-Plan 2 — Runtime Chat Pipeline, Guardrail, & Layanan Terkait

> Bagian dari [00-master-roadmap.md](./00-master-roadmap.md)
> Prasyarat: Fase 1 selesai
> Branch target: `feat/sub-persona-chat-runtime`

---

## 1. Tujuan Fase 2
Memastikan setiap pesan WhatsApp/Telegram yang masuk, simulasi dashboard, dan worker *AI Proactive Follow-Up* mengeksekusi konfigurasi **efektif** hasil pewarisan `Induk (bot_configs)` -> `Sub-Persona (sub_personas)` secara deterministik, aman, dan hemat token.

---

## 2. Arsitektur Resolusi Pewarisan (`EffectivePersonaResolver`)

Untuk menjaga [context-loader.ts](../../../../apps/api/src/modules/chat/pipeline/context-loader.ts) (305 baris) dan [chat.service.ts](../../../../apps/api/src/modules/chat/chat.service.ts) (351 baris) tetap ringkas (<= 400 baris), buat modul mandiri baru:

- `apps/api/src/modules/chat/pipeline/effective-persona.resolver.ts` (~130 baris)
- `apps/api/src/modules/chat/pipeline/kb-scope-query.helper.ts` (~120 baris)

### 2.1 Aturan Merge (Induk -> Sub-Persona)
Jika `subPersonaId == null` atau `sub_persona.is_active == false` -> hasil 100% identik dengan sistem lama.
Jika aktif, lakukan resolusi *field-by-field*:

| Pengaturan | Jika Sub-Persona = `NULL` / Kosong | Jika Sub-Persona Diisi |
| :--- | :--- | :--- |
| `botName` | `bot_configs.{assistant\|admin}_bot_name` | `sub_personas.bot_name_override` |
| `responseLanguage` | `bot_configs.{assistant\|admin}_language` | `sub_personas.language_override` |
| `customPersonaPrompt` | `bot_configs.{assistant\|admin}_persona_prompt` | `inherit_plus_custom`: gabung aturan induk + blok `ATURAN KHUSUS CABANG (<name>)`; `custom_only`: pakai `sub_personas.compiled_persona_prompt` saja |
| `kbEntries` & `sheetSources` | Semua `visibility_scope = 'root'` (sesuai `is_internal`) | `inherit_plus_custom`: `root` UNION `linked`; `custom_only`: **HANYA** `linked` |
| `multiBubbleReplyEnabled` | `bot_configs.multi_bubble_reply_enabled` | `sub_personas.override_multi_bubble` |
| `operatingHoursEnabled` | Ikut `bot_configs.business_hours` | `false` -> bypass jam tutup (tetap dibalas 24/7) |
| `financeMcpEnabled` | `true` jika `assistant` + Pro; `false` jika `admin` | Jika `assistant`: ikuti `override_finance_mcp` (default `false`); jika `admin`: **selalu `false`** |
| `bookingEnabled` | `bot_configs.customer_booking_config.enabled` | `sub_personas.override_booking` |
| `followupEnabled` | `bot_configs.proactive_followup_config.enabled` | `sub_personas.override_followup` |
| `moderationEnabled` | `bot_configs.group_moderation_enabled` | `sub_personas.override_moderation` |
| `scopeMode` | `assistant` -> `flexible_general`; `admin` -> `business_only` | `sub_personas.scope_mode` (jika `flexible_general` di `admin`, boleh ngobrol santai tapi **anti-leakage tetap aktif 100%**) |

---

## 3. Perubahan per Titik di Pipeline Chat

### 3.1 `AccessGate` ([access-gate.ts](../../../../apps/api/src/modules/chat/pipeline/access-gate.ts))
- Ambil `car.sub_persona_id` saat membaca `channel_access_rules` (plus `sp.is_active`, `sp.override_moderation`).
- Kembalikan `subPersonaId?: string | null` pada `AccessGateResult`.
- Jika `sp.override_moderation === false`, lewati evaluasi moderasi otomatis untuk cabang tersebut.

### 3.2 `OperatingHoursEvaluator` ([operating-hours.evaluator.ts](../../../../apps/api/src/modules/chat/pipeline/operating-hours.evaluator.ts))
- Tambahkan opsi opsional `bypassOperatingHours?: boolean` dari hasil resolusi sub-persona (tetap fail-safe jika tidak diisi).

### 3.3 `ContextLoader` ([context-loader.ts](../../../../apps/api/src/modules/chat/pipeline/context-loader.ts))
- Delegasikan query KB & Live Sheet ke `kb-scope-query.helper.ts`:
  - **Induk (`subPersonaId == null`):** `WHERE visibility_scope = 'root' AND (...is_internal...)`
  - **Sub-Persona (`inherit_plus_custom`):** `WHERE (visibility_scope = 'root' OR id IN (SELECT kb_id FROM sub_persona_kb_links WHERE sub_persona_id = ...)) AND (...is_internal...)`
  - **Sub-Persona (`custom_only`):** `WHERE id IN (SELECT kb_id FROM sub_persona_kb_links WHERE sub_persona_id = ...) AND (...is_internal...)`
- **Hemat Token untuk Mode Mandiri Non-Bisnis:**
  - Jika `kb_inheritance_mode === 'custom_only'` DAN `override_operating_hours === false`, jangan menyuntikkan blok `"JAM OPERASIONAL RESMI TOKO"` dan `"STATUS FITUR BOOKING"` yang tidak relevan (mis. di *Grup Keluarga* / *Grup Main Game*).
- Pertahankan pemuatan `knowledge_base_media` hanya untuk `kb_id` yang lolos filter cakupan sub-persona.

### 3.4 `FinanceChatOrchestrator` ([finance-chat.orchestrator.ts](../../../../apps/api/src/modules/chat/pipeline/finance-chat.orchestrator.ts))
- Terima `allowFinanceMcp?: boolean` (dari `EffectivePersonaConfig`).
- Jika `persona === 'assistant'` namun `subPersonaId` aktif dan `allowFinanceMcp === false`:
  - Tidak menyuntikkan `financeTools` / `injectedFinanceSkills`, dan menonaktifkan `BookkeepingPersister` legacy untuk turn tersebut.

### 3.5 `GuardrailService` & `CustomerScopeChecker` ([guardrail.service.ts](../../../../apps/api/src/modules/chat/guardrail.service.ts))
- Tambahkan parameter opsional `scopeMode?: 'business_only' | 'flexible_general'` pada `GuardrailValidationInput`.
- Jika `scopeMode === 'flexible_general'`, `CustomerScopeChecker` tidak menolak obrolan santai, namun proteksi `leakage` & moderasi SARA **tetap aktif 100%**.
- Audit tetap memakai `knowledgeBaseContext` efektif milik sub-persona, sehingga KB eksklusif (mis. harga *Reseller*) tidak dianggap halusinasi.

### 3.6 `Simulasi Persona` ([simulate-persona-chat.action.ts](../../../../apps/api/src/modules/owner/personalisasi/actions/simulate-persona-chat.action.ts))
- Terima parameter opsional `sub_persona_id?: string | null` pada `POST /api/owner/personalisasi/simulate`.

### 3.7 `AI Proactive Follow-Up` ([scan-owner-inactive-leads.action.ts](../../../../apps/api/src/modules/owner/followup/actions/scan-owner-inactive-leads.action.ts))
- Lewati kandidat yang berada di sub-persona dengan `override_followup === false`.
- Hormati `kb_inheritance_mode` + `sub_persona_kb_links` (tetap `is_internal = false`) di `followup-kb-context.builder.ts`.

---

## 4. Kriteria Selesai Fase 2
- Zero regression untuk kontak/grup tanpa sub-persona.
- Pengujian simulasi & unit test membuktikan isolasi KB Reseller, mode Mandiri Grup Main Game (`Finance MCP: OFF`), dan mode Gabung Grup Para Admin (`Finance MCP: ON`).
- Semua file di `apps/api/src/modules/chat/` tetap <= 400 baris.
