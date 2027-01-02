# Sub-Plan 4 — Integrasi Mesi Studio (Copilot), MCP Server, & Verifikasi E2E

> Bagian dari [00-master-roadmap.md](./00-master-roadmap.md)
> Prasyarat: Fase 1, Fase 2, dan Fase 3 selesai
> Branch target: `feat/sub-persona-copilot-and-e2e`

---

## 1. Tujuan Fase 4
1. Memungkinkan owner (Paket Pro) membuat, mengatur, dan memindahkan cabang Sub-Persona cukup lewat obrolan di **Mesi Studio (Copilot)** maupun melalui **Meseid MCP Server** eksternal.
2. Melaksanakan verifikasi menyeluruh lintas API, Web, dan Bot sebelum seluruh rangkaian dirilis ke produksi.

---

## 2. Integrasi Mesi Studio (Copilot) & Meseid MCP Server

Semua tool baru tetap mengikuti pola **Proposal Preview Before/After + Approval + Undo** pada `modules/copilot/` dan token domain `'persona'` pada `modules/mcp-server/`:

| Nama Tool | Akses | Fungsi |
| :--- | :--- | :--- |
| `sub_persona_list` | Read-Only | Membaca struktur Pohon Faktor (2 induk + daftar sub-persona + ringkasan KB & anggota) |
| `sub_persona_create` | Mutasi (Proposal) | Membuat sub-persona baru di bawah `assistant` atau `admin` |
| `sub_persona_update` | Mutasi (Proposal) | Mengubah gaya bicara, aturan, mode KB (`inherit_plus_custom` / `custom_only`), atau saklar fitur |
| `sub_persona_assign_targets` | Mutasi (Proposal) | Menugaskan / memindahkan nomor atau grup ke cabang sub-persona tertentu |
| `sub_persona_sync_kb` | Mutasi (Proposal) | Menautkan / melepas entri KB & Live Sheet khusus pada sub-persona |

File baru (patuh SRP <= 120 baris/file):
- `apps/api/src/modules/copilot/tools/sub-personas/` (5 file tool terpisah, didaftarkan di `tool.registry.ts`).
- Ekspose 5 tool yang sama di `apps/api/src/modules/mcp-server/` di bawah domain `'persona'`.

---

## 3. Matriks Pengujian & Verifikasi Lengkap

### 3.1 API Unit & Security Tests (`apps/api/tests/unit/`)
1. **Isolasi Multi-Tenant & RLS (`sub_persona_rls.unit.test.ts`)**
2. **Keamanan & Anti-Escalation (`sub_persona_security.unit.test.ts`):**
   - Menolak `override_finance_mcp = true` pada sub-persona `admin`.
   - Menolak penautan KB/Sheet `is_internal = true` pada sub-persona `admin`.
   - Menolak pemindahan kontak utama owner ke cabang `admin`.
   - `DELETE` sub-persona mengembalikan kontak/grup ke induk (`sub_persona_id = NULL`).
3. **Resolusi Pewarisan & Runtime (`effective_persona_resolver.unit.test.ts`):**
   - `inherit_plus_custom` vs `custom_only`, `override_finance_mcp = false`, `scope_mode = flexible_general` + anti-leakage tetap aktif.
4. **Proactive Follow-Up (`followup_sub_persona.unit.test.ts`)**
5. **Spec Sync:** Menjalankan [spec_sync.unit.test.ts](../../../../apps/api/tests/unit/security/spec_sync.unit.test.ts).

### 3.2 Web UI Tests & Build (`apps/web`)
1. `sub-persona-tree.ui.test.ts` (2 induk, garis solid vs putus-putus, `+N lainnya`, drawer).
2. `theme-v2-consistency.ui.test.ts` (nol emoji, nol simbol mentah, Night Theme).
3. `npm run test` & `npm run build` hijau.

### 3.3 Audit Kepatuhan `AGENTS.md` & E2E Nyata
- 0 file > 400 baris di seluruh berkas baru/ubah.
- Uji nyata 4 sub-persona contoh (*Grup Para Admin*, *Grup Keluarga*, *Grup Main Game*, *Grup Komunitas*, *Reseller VIP*) via Simulasi & Telegram/WhatsApp.
