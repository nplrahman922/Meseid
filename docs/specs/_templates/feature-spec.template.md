# Template Spesifikasi Fitur — Meseid Spec-Driven Development

> **Instruksi Penggunaan:** Salin template ini ke `docs/specs/domains/<nomor>-<nama-domain>.spec.md` (atau tambahkan blok `FR` baru ke domain yang relevan) **sebelum** mengimplementasikan fitur baru. Setelah selesai, daftarkan setiap ID `FR`/`NFR` ke [traceability-matrix.md](../traceability-matrix.md) dan jalankan `bun run test:unit` agar `spec_sync.unit.test.ts` lulus.

---

## 1. Ringkasan Domain & Aktor
- **Domain:** `<Nama Domain / Fitur>`
- **Aktor Terlibat:** `<ACT-01..ACT-06>`
- **Tujuan Bisnis:** `<1–2 kalimat nilai bisnis fitur>`

## 2. Aturan Bisnis Mutlak (*Invariants*)
- `<Aturan 1 — mis. batas tenant RLS, paket Free/Pro, atau kebijakan fail-closed>`
- `<Aturan 2>`

## 3. Kebutuhan Fungsional (`FR-XX`) — Format EARS
| ID | Pernyataan Kebutuhan (EARS) | Prioritas |
| :--- | :--- | :---: |
| `FR-XX.1` | `WHEN` `<pemicu>`, `THE SYSTEM SHALL` `<perilaku terukur>`. | `P0` |
| `FR-XX.2` | `IF` `<kondisi gagal/pelanggaran>`, `THEN THE SYSTEM SHALL` `<respons aman>`. | `P1` |

## 4. Kontrak Antarmuka
- **HTTP Endpoints (`apps/api`):**
  - `METHOD /api/...` — `<ringkasan payload & respons>`
- **Bot Gateway / Events (`apps/bot`):** *(jika relevan)*
  - `<event atau endpoint internal>`
- **Tabel & Routine Database:**
  - Tabel: `<nama_tabel>` | Function/Trigger: `<nama_fungsi>`
- **UI Panel (`apps/web`):**
  - `<path panel Svelte>`

## 5. Transisi Status & Kasus Batas (*Edge Cases*)
- `<State A> -> <State B>: <syarat & efek samping>`
- `<Kasus batas: input kosong, kuota habis, timeout, konflik lintas tenant>`

## 6. Pemetaan Verifikasi (Whitebox & Blackbox)
- **Whitebox Unit / Integration:** `[<nama-test>](../../../apps/...)`
- **Blackbox Scenarios:** `BB-XX.1`, `BB-XX.2`
