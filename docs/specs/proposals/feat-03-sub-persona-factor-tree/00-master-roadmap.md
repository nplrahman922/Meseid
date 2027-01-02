# Master Roadmap — Sub-Persona 2 Induk & Visualisasi Pohon Faktor

Dokumen ini adalah rencana induk untuk menghadirkan fitur **Sub-Persona Hierarkis (2 Induk Mutlak: `Owner` & `Admin Toko`)**, **Knowledge Base & Live Sheet fleksibel per Sub-Persona**, serta **Visualisasi Pohon Faktor Interaktif** di dashboard Meseid.

Agar implementasi presisi, mudah diverifikasi, dan mematuhi seluruh aturan [AGENTS.md](../../../../AGENTS.md) (SRP per berkas, batas keras <= 400 baris/file, multi-tenant RLS, nol emoji UI, dan alur PR-only ke `main`), pekerjaan dipecah menjadi **4 Sub-Plan independen** yang dieksekusi berurutan.

---

## 1. Prinsip Arsitektur Inti

1. **Tepat 2 Induk Mutlak (`assistant` = Owner, `admin` = Admin Toko):**
   - Setiap sub-persona wajib bernaung di bawah salah satu dari dua induk tersebut (`parent_persona IN ('assistant', 'admin')`).
   - Semua sub-persona di bawah `Owner` tetap mewarisi identitas `assistant`; semua sub-persona di bawah `Admin Toko` tetap berada di koridor `admin`.
   - Nomor/grup yang belum di-assign ke sub-persona mana pun tetap berjalan 100% seperti perilaku produksi saat ini (*backward-compatible*).
2. **KB & Live Sheet Dua Arah (Pewarisan + Eksklusif):**
   - Induk memiliki **KB Induk** (`visibility_scope = 'root'`).
   - Sub-persona dapat memiliki **KB & Live Sheet Khusus** (`visibility_scope = 'sub_persona_only'`) yang **tidak muncul di induk** dan **tidak bocor ke sub-persona lain**.
   - Setiap sub-persona memilih salah satu mode pewarisan KB:
     - **`inherit_plus_custom` (Gabung — Garis Solid):** KB Induk + KB Khusus Sub-Persona.
     - **`custom_only` (Mandiri — Garis Putus-Putus):** Hanya KB Khusus Sub-Persona (lepas KB induk; ideal untuk *Grup Keluarga* / *Grup Main Game*).
   - Satu entri KB/Sheet khusus bisa ditautkan ke **satu atau beberapa sub-persona** sekaligus melalui tabel relasi many-to-many.
3. **Proteksi Keamanan Fail-Closed:**
   - Sub-persona di bawah `admin` **dilarang** menautkan entri KB/Sheet `is_internal = true` dan **dilarang** mengaktifkan `Finance MCP`.
   - Sub-persona baru di bawah `assistant` (mis. untuk grup) **default `override_finance_mcp = false`** agar grup non-keuangan (*Grup Keluarga*, *Grup Main Game*) tidak sengaja membuka akses pencatatan kas; owner dapat mengaktifkannya secara eksplisit (mis. untuk *Grup Para Admin*).
   - Kontak utama pemilik usaha (`isOwner`) terkunci pada induk `assistant` (hanya boleh masuk sub-persona di bawah `Owner`).
4. **Visualisasi Pohon Faktor:**
   - Top-down branching tree di desktop (dengan konektor SVG solid vs putus-putus, *lineage highlight*, ringkasan chip `+N lainnya`, dan panel editor slide-over di kanan).
   - Otomatis berubah ke *vertical indented tree* di layar mobile.

---

## 2. Daftar Sub-Plan & Urutan Eksekusi

| Fase | Dokumen Rencana | Cakupan Utama | Strategi PR Disarankan |
| :--- | :--- | :--- | :--- |
| **Fase 1** | [01-database-and-domain-api.md](./01-database-and-domain-api.md) | Migrasi SQL `007_sub_personas.sql` + RLS, domain backend `sub-personas` (CRUD + Tree API + Assign Target), & integrasi scoping di modul `kb`, `kb/sheets`, `kanal` | PR #1: `feat/sub-persona-schema-and-api` |
| **Fase 2** | [02-runtime-chat-guardrail-and-services.md](./02-runtime-chat-guardrail-and-services.md) | `EffectivePersonaResolver`, integrasi `AccessGate`, `ContextLoader`, `OperatingHoursEvaluator`, `FinanceChatOrchestrator`, `GuardrailService`, `Proactive Follow-Up`, & `Simulasi Persona` | PR #2: `feat/sub-persona-chat-runtime` |
| **Fase 3** | [03-factor-tree-ui-and-dashboard.md](./03-factor-tree-ui-and-dashboard.md) | UI **Pohon Faktor Interaktif** di tab `Persona Bot`, Drawer Editor 4-tab, Modal Buat Sub-Persona, Night Theme, serta integrasi ringan di `Knowledge Base`, `Kanal`, & `Simulasi` | PR #3: `feat/sub-persona-factor-tree-ui` |
| **Fase 4** | [04-copilot-mcp-and-verification.md](./04-copilot-mcp-and-verification.md) | Tool Mesi Studio (Copilot) & MCP Server untuk Sub-Persona, matriks unit/UI test lengkap, audit batas 400 baris, & checklist verifikasi E2E produksi | PR #4: `feat/sub-persona-copilot-and-e2e` |

```mermaid
flowchart LR
    P1["Fase 1: DB Schema, RLS & Domain API"] --> P2["Fase 2: Chat Runtime, Guardrail & Services"]
    P1 --> P3["Fase 3: UI Pohon Faktor & Integrasi Dashboard"]
    P2 --> P4["Fase 4: Copilot, MCP & Verifikasi E2E"]
    P3 --> P4
```

---

## 3. Keputusan Default yang Disepakati
1. **Kedalaman Pohon:** Maksimal **3 lapis visual** (`Induk` -> `Sub-Persona` -> `Nomor/Grup`), dengan kolom opsional `parent_sub_persona_id` disiapkan di DB untuk ekstensi di masa depan.
2. **Relasi KB <-> Sub-Persona:** **Many-to-Many** (`sub_persona_kb_links` & `sub_persona_sheet_links`) agar 1 entri KB/Live Sheet khusus bisa dipakai oleh lebih dari 1 sub-persona tanpa duplikasi.
3. **Lokasi Menu UI:** Tab baru **"Peta Pohon Persona"** di dalam menu **Persona Bot**.
4. **Kebijakan Paket Free vs Pro:** Terisolasi di `sub-persona-quota.guard.ts` (default awal Free: maks 2 sub-persona per induk, Pro: tidak terbatas — mudah disesuaikan kapan saja).

---

## 4. Guardrail Kualitas Lintas Semua Fase
- **Batas File <= 400 Baris:** File besar eksisting (`PersonaBotRoot.svelte` 387 baris, `PersonaConfigForm.svelte` 398 baris, `KnowledgeBaseRoot.svelte` 397 baris, `AllowedContactsCard.svelte` 389 baris, `owner.ts` 393 baris, `discussion-orchestrator.ts` 399 baris) tidak ditambah logika gemuk; seluruh fitur baru diletakkan pada sub-modul & komponen terpisah.
- **Zero Emojis & Uniform Inline SVG:** Seluruh ikon pohon faktor, status badge, dan tombol wajib inline SVG (`stroke-width="2"`, `stroke-linecap="round"`, `stroke-linejoin="round"`).
- **Backward-Compatible Migrations:** Tidak ada penghapusan/rename kolom aktif di `bot_configs`, `knowledge_base`, `kb_sheet_sources`, atau `channel_access_rules`.
