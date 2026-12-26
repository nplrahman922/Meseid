# Spesifikasi Domain 08: Keuangan SAK EMKM, Google Workspace MCP & Ekspor Laporan

> **Dokumen:** `docs/specs/domains/08-finance-sak-emkm-mcp.spec.md`  
> **Cakupan Requirement:** `FR-11` (Google Workspace OAuth Inkremental, Pembukuan SAK EMKM, 7 AI MCP Tools & OCR, Ripple Sync Google Sheets, Ekspor PDF/Excel)  
> **Aktor:** `ACT-03` (Owner Pro), `ACT-04` (Pelanggan Umum — Ditolak)

---

## 1. Ringkasan Domain & Aturan Bisnis Mutlak (*Invariants*)

Domain ini (khusus paket **Pro**) menyediakan sistem pembukuan double-entry sesuai **SAK EMKM** yang terhubung langsung dengan Google Drive/Sheets (Blueprint 01–05), dapat dioperasikan dari Dashboard Web maupun chat Asisten (teks, Voice Note, & foto nota OCR) melalui **7 AI MCP Tools**, serta mendukung ekspor PDF (4 skala usaha) dan Excel (15 tab).

**Invariants:**
- **Double-Entry Immutability:** Setiap jurnal umum wajib seimbang (`SUM(debit) = SUM(credit)`, dijaga `check_journal_balance` & `fn_post_journal`). Jurnal yang sudah diposting bersifat *immutable* (`trigger_prevent_journal_mutation`); koreksi/penghapusan wajib melalui jurnal pembalik (`fn_reverse_journal`).
- **Isolasi Pelanggan Mutlak:** Pelanggan (persona `admin`) dilarang keras memicu pembukuan kas/jurnal dari teks maupun foto nota; gerbang autentikasi 3-kunci pada MCP hanya mengeksekusi tool keuangan untuk Owner terverifikasi.
- **Never Downgrade Scopes:** Menghubungkan Google Drive & Sheets secara inkremental wajib mempertahankan scope Google Calendar yang sudah aktif.
- **Anti-`#REF!` & Self-Healing Sheets:** Pembaruan baris di Google Sheets dilindungi *Redis distributed lock*, pelacakan baris (`finance_sheet_row_map`), dan pemulihan otomatis (*self-healing resync*) jika file spreadsheet dipindah ke *Trash*.

---

## 2. Kebutuhan Fungsional (`FR-11`) — Format EARS

| ID | Pernyataan Kebutuhan (EARS) | Prioritas |
| :--- | :--- | :---: |
| `FR-11.1` | `WHERE` Owner berstatus Pro dan memicu koneksi Google Workspace (`POST /api/owner/dokumen/workspace/init` / `PUT /api/owner/dokumen/workspace/bind`), `THE SYSTEM SHALL` menambahkan scope Drive & Sheets secara inkremental tanpa mencabut scope Calendar (*Never Downgrade Scopes*), membuat struktur folder Meseid beserta Blueprint Spreadsheet 01–05, dan menyimpan ikatannya pada `finance_sheet_bindings`. | `P2` |
| `FR-11.2` | `WHEN` Owner Pro mencatat transaksi melalui Dashboard (`POST /api/owner/keuangan/journals`) atau chat WA/TG (teks, Voice Note, maupun foto struk/nota OCR via 7 AI MCP Tools + disambiguasi & konfirmasi 12 bahasa), `THE SYSTEM SHALL` memposting jurnal seimbang ke `jurnal_umum`/`jurnal_baris` (serta `buku_pembantu`, `fixed_assets`, `transaction_evidences` bila relevan) dan memicu *debounce ripple sync* ke Google Sheets. | `P0` |
| `FR-11.3` | `IF` Pelanggan Umum (mode `admin`) mengirim kalimat pembukuan kas atau foto struk belanja ke bot, `THEN THE SYSTEM SHALL` menolak pencatatan keuangan, membuang payload `transaction`/`finance_mcp`, dan tidak menyentuh jurnal maupun Google Sheets Owner. | `P0` |
| `FR-11.4` | `WHEN` Owner mengubah (`PUT /api/owner/keuangan/journals/:id`) atau membatalkan (`DELETE /api/owner/keuangan/journals/:id`) transaksi dari web/chat, `THE SYSTEM SHALL` membuat jurnal pembalik melalui `fn_reverse_journal`, menerjemahkan label pembalikan ke bahasa bisnis ramah di UI (`formatJournalBusinessDisplay`), dan memperbarui baris terkait di Google Sheets tanpa merusak rumus (`anti-#REF!`). | `P2` |
| `FR-11.5` | `WHEN` file spreadsheet di Google Drive terdeteksi rusak atau berada di *Trash* dan Owner menjalankan `POST /api/owner/dokumen/workspace/resync`, `THE SYSTEM SHALL` melakukan *self-healing resync* dengan Redis lock dan menyinkronkan ulang seluruh baris dari PostgreSQL secara bersih. | `P1` |
| `FR-11.6` | `WHEN` Owner meminta laporan keuangan (`GET /api/owner/keuangan/reports`, `GET /api/owner/keuangan/tax-summary`) atau ekspor arsip (`POST /api/owner/dokumen/export-finance`), `THE SYSTEM SHALL` menghasilkan dokumen **PDF (4 skala usaha)** maupun **Excel (15 tab)** yang konsisten dengan Buku Besar/Neraca/Laba Rugi, menyimpannya ke Pusat Arsip berversi (`v1`, `v2`), serta mendukung pemilihan bagian laporan selektif pada query chat. | `P0` |

---

## 3. Kontrak Antarmuka

- **HTTP Endpoints (`apps/api` — prefix `/api/owner/keuangan`):**
  - `GET /accounts`, `GET /journals`, `POST /journals`, `PUT /journals/:id`, `DELETE /journals/:id`
  - `PATCH /evidences/:id/verify`, `GET /subledger`, `POST /subledger/settle`, `GET /assets`, `POST /assets`, `GET /reports`, `GET /tax-summary`, `PATCH /tax-ntpn`
- **Database (`PostgreSQL`):**
  - Tabel: `accounts`, `jurnal_umum`, `jurnal_baris`, `buku_pembantu`, `parties`, `fixed_assets`, `transaction_evidences`, `finance_tax_payments`, `finance_sheet_bindings`, `finance_sheet_row_map`
  - Views: `buku_besar`, `buku_kas`, `neraca_saldo`, `subledger_aging`, `buku_aset_tetap`, `manajemen_bukti_transaksi`
  - Functions: `fn_post_journal`, `fn_reverse_journal`, `check_journal_balance`, `fn_trial_balance`, `fn_income_statement`, `fn_balance_sheet`, `fn_financial_ratios`, `fn_fixed_assets_schedule`, `fn_monthly_revenue_breakdown`, `fn_spt_annual_summary`
- **UI Panel (`apps/web`):**
  - [`apps/web/src/panels/users/keuangan/`](../../../apps/web/src/panels/users/keuangan/)

---

## 4. Transisi Status & Kasus Batas
- Siklus Jurnal: `Draft MCP -> Konfirmasi Owner -> Posted (Immutable) -> [Edit/Hapus: Reversed + Jurnal Pembalik] -> Ripple Sync Google Sheets`.
- Status Bukti Transaksi: `unverified -> verified_by_owner | matched` (`PATCH /evidences/:id/verify`).

---

## 5. Pemetaan Verifikasi
- **Whitebox Unit & Integration:**
  - [`finance_report_sections.unit.test.ts`](../../../apps/api/tests/unit/finance/finance_report_sections.unit.test.ts), [`google_oauth_incremental_mcp.unit.test.ts`](../../../apps/api/tests/unit/finance/google_oauth_incremental_mcp.unit.test.ts)
  - [`finance_core_ledger.integration.test.ts`](../../../apps/api/tests/integration/db/finance_core_ledger.integration.test.ts), [`finance_mcp_bindings_rls.integration.test.ts`](../../../apps/api/tests/integration/db/finance_mcp_bindings_rls.integration.test.ts)
  - [`finance_workspace_fase1.integration.test.ts`](../../../apps/api/tests/integration/finance/finance_workspace_fase1.integration.test.ts), [`finance_core_fase2.integration.test.ts`](../../../apps/api/tests/integration/finance/finance_core_fase2.integration.test.ts), [`finance_sync_fase3.integration.test.ts`](../../../apps/api/tests/integration/finance/finance_sync_fase3.integration.test.ts), [`finance_ripple_resync_fase3.integration.test.ts`](../../../apps/api/tests/integration/finance/finance_ripple_resync_fase3.integration.test.ts), [`finance_export_fase4.integration.test.ts`](../../../apps/api/tests/integration/finance/finance_export_fase4.integration.test.ts), [`finance_mcp_fase5.integration.test.ts`](../../../apps/api/tests/integration/finance/finance_mcp_fase5.integration.test.ts), [`finance_12lang_templates.integration.test.ts`](../../../apps/api/tests/integration/finance/finance_12lang_templates.integration.test.ts)
  - Web: [`keuangan.ui.test.ts`](../../../apps/web/src/panels/users/keuangan/keuangan.ui.test.ts)
- **Blackbox Scenarios:** `BB-11.1`, `BB-11.2`, `BB-11.3`, `BB-11.4`, `BB-11.5`, `BB-11.6`
