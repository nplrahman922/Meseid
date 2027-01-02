# Sub-Plan 3 — Visualisasi Pohon Faktor & Integrasi UI Dashboard

> Bagian dari [00-master-roadmap.md](./00-master-roadmap.md)
> Prasyarat: Fase 1 selesai (dan Fase 2 untuk tombol "Simulasi Cabang Ini")
> Branch target: `feat/sub-persona-factor-tree-ui`

---

## 1. Tujuan Fase 3
Menghadirkan antarmuka **Pohon Faktor Interaktif** di dashboard Meseid yang jernih, cepat dipahami, responsif (desktop + mobile), selaras penuh dengan tema Terang & **Night Theme**, serta mematuhi aturan `AGENTS.md` (nol emoji, nol simbol teks mentah, seluruh komponen <= 400 baris).

---

## 2. Penempatan & Tata Letak Utama

Di dalam menu **Persona Bot** (`apps/web/src/panels/users/persona-bot/`), tambahkan tab tingkat atas yang bersih:
1. **`Pengaturan Induk`** — Tampilan konfigurasi 2 induk (`Asisten Bisnis` & `Admin Toko`) + Model AI + Multi-Bubble seperti sekarang.
2. **`Peta Pohon Persona`** — Kanvas **Pohon Faktor Interaktif** lengkap dengan toolbar filter & drawer editor kanan.

Karena [PersonaBotRoot.svelte](../../../../apps/web/src/panels/users/persona-bot/PersonaBotRoot.svelte) sudah **387 baris**, blok tab dipisah ke `PersonaBotTabs.svelte` (~45 baris) dan `<PersonaTreeRoot />` dirender secara kondisional agar `PersonaBotRoot.svelte` tetap <= 395 baris.

---

## 3. Struktur Komponen Modular Pohon Faktor

Buat sub-folder `apps/web/src/panels/users/persona-bot/tree/`:

```text
apps/web/src/panels/users/persona-bot/tree/
├── sub-persona.types.ts                # Tipe tree payload, node, & form state (~90 baris)
├── sub-persona-api.service.ts          # Klien HTTP API Fase 1 (~140 baris)
├── sub-persona.presets.ts              # Template cepat opsional (Grup Admin, Komunitas, Reseller, Keluarga, Game) (~90 baris)
├── PersonaTreeRoot.svelte              # Container: fetch tree, toolbar search/filter, state drawer (~190 baris)
├── FactorTreeCanvas.svelte             # Layout pohon faktor desktop (Top-Down + garis SVG) & mobile (Indented) (~240 baris)
├── FactorTreeRootNode.svelte           # Kartu Node Bisnis, Induk Owner, & Induk Admin Toko (~120 baris)
├── FactorTreeSubPersonaNode.svelte     # Kartu Node Sub-Persona + badge Gabung/Mandiri + ikon status + expand/collapse (~190 baris)
├── FactorTreeLeafGroup.svelte          # Daftar 4 chip daun (Nomor/Grup) + tombol "+N lainnya" + drag/drop opsional (~170 baris)
├── SubPersonaEditorDrawer.svelte       # Drawer kanan 4-tab: Profil, KB Khusus, Anggota, Saklar Fitur (~260 baris)
├── SubPersonaDrawerKbTab.svelte        # Pemilih & pengelola KB + Live Sheet khusus cabang (~180 baris)
├── SubPersonaDrawerTargetsTab.svelte   # Pencarian, assign/lepas, & pindah cabang kontak/grup (~180 baris)
└── SubPersonaCreateModal.svelte        # Modal buat sub-persona baru + pilih template cepat (~190 baris)
```

---

## 4. Detail Interaksi Visual Pohon Faktor

### 4.1 Hirarki & Konektor SVG
- **Level 0 (Akar Bisnis):** 1 kartu ringkas nama usaha + total cabang & kontak aktif.
- **Level 1 (2 Induk Mutlak):** Bercabang kiri & kanan (`Owner` vs `Admin Toko`).
- **Level 2 (Sub-Persona):**
  - **Garis konektor SVG solid** -> Mode **`Gabung Induk`** (`inherit_plus_custom`).
  - **Garis konektor SVG putus-putus (`stroke-dasharray="5 4"`)** -> Mode **`Mandiri`** (`custom_only`).
  - **Lineage Highlight:** Hover/klik node menyalakan jalur garis dari Akar -> Induk -> Sub-Persona -> Daun.
- **Level 3 (Daun: Nomor & Grup):**
  - Maksimal **4 chip** ditampilkan langsung + tombol **`+N lainnya`** untuk membuka daftar lengkap di drawer kanan.
  - Kontak/grup tanpa sub-persona tetap tampil rapi dalam kotak kecil **`Langsung ikut Induk`**.

### 4.2 Responsivitas & Night Theme
- **Mobile (`< 768px`):** Otomatis beralih ke **pohon vertikal berindentasi** dengan garis siku kiri SVG.
- **Night Theme ([night-theme.css](../../../../apps/web/src/routes/night-theme.css)):** Menggunakan permukaan standar `bg-white` / `bg-[#FAF9F6]` / `bg-[#F3F3EE]` di dalam `<main>` agar otomatis terpetakan ke Warm Obsidian Paper di mode gelap.
- Seluruh tombol aksi menyertakan ikon inline SVG (`stroke-width="2"`, `stroke-linecap="round"`, `stroke-linejoin="round"`), tanpa emoji dan tanpa simbol mentah.

### 4.3 Drawer Editor 4-Tab (`SubPersonaEditorDrawer.svelte`)
1. **Profil & Gaya:** Nama cabang, nama bot override, bahasa override, gaya bicara, aturan khusus, & tombol **"Uji di Simulasi"**.
2. **KB & Live Sheet:** Toggle `Gabung Induk` vs `Mandiri`, checklist KB/Sheet khusus, & pintasan **"+ Buat KB Khusus"**.
3. **Nomor & Grup:** Daftar anggota cabang + pencarian & pemindahan kontak/grup antar cabang.
4. **Saklar Fitur:** `Ikuti Induk | Aktif | Nonaktif` untuk Jam Operasional, Multi-Bubble, Moderasi, Booking, Follow-Up, Mode Topik, dan **Akses Keuangan MCP** (khusus induk Owner dengan peringatan keamanan grup).

---

## 5. Integrasi Ringan ke Panel Lain
1. **Knowledge Base (`AddEntryModal.svelte`, `LiveSheetWizardStep3.svelte`, `BusinessEntriesCard.svelte`, `LiveSheetsCard.svelte`):** Pemilih *"Cakupan KB"* (`Induk` vs `Khusus Sub-Persona`) + badge nama cabang.
2. **Kanal (`AccessRulesTableRow.svelte`):** Badge + dropdown cepat *"Cabang Persona"* per baris.
3. **Simulasi Persona (`PersonaPreviewCard.svelte`):** Selector target uji (`Induk Owner`, `Induk Admin Toko`, atau Sub-Persona).

---

## 6. Kriteria Selesai Fase 3
- Pohon faktor & drawer bekerja mulus di Desktop & Mobile, Light & Night Theme.
- `npm run test` (Vitest) & `npm run build` di `apps/web` hijau, termasuk `theme-v2-consistency.ui.test.ts`.
- Seluruh berkas `.svelte` & `.ts` tetap <= 400 baris.
