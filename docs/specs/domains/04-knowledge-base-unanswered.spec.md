# Spesifikasi Domain 04: Knowledge Base, Media Foto & Pertanyaan Tak Terjawab

> **Dokumen:** `docs/specs/domains/04-knowledge-base-unanswered.spec.md`  
> **Cakupan Requirement:** `FR-06` (KB Publik vs Internal, Lampiran Media, Pertanyaan Tak Terjawab, & Live Spreadsheet Google Sheets)  
> **Aktor:** `ACT-02` (Owner Free), `ACT-03` (Owner Pro), `ACT-04` (Pelanggan Umum)

---

## 1. Ringkasan Domain & Aturan Bisnis Mutlak (*Invariants*)

Domain ini menyediakan sumber kebenaran (*ground truth*) utama bagi bot AI untuk menjawab pertanyaan produk, harga, SOP, serta mengirim foto katalog secara otomatis, sekaligus mencatat kesenjangan pengetahuan (*unanswered questions*).

**Invariants:**
- Setiap entri `knowledge_base` memiliki bendera `is_internal`: `false` (Publik — boleh dibaca pelanggan & owner) atau `true` (Internal Rahasia — **hanya** disuntikkan ke prompt persona `assistant` / Owner).
- Maksimal **3 lampiran foto** per entri KB (`knowledge_base_media`).
- `ContextLoader` wajib memfilter `is_internal = false` di level query SQL setiap kali memproses pesan Pelanggan (`isOwner = false`), sebelum prompt dikirim ke LLM.
- Setiap sumber Live Spreadsheet (`kb_sheet_sources`) wajib menerapkan **Column Allowlist (`selected_columns`)** sehingga kolom sensitif yang tidak dicentang dibuang sebelum disimpan ke snapshot maupun dikirim ke LLM, serta seluruh panggilan HTTP Google API wajib berjalan di luar transaksi DB.

---

## 2. Kebutuhan Fungsional (`FR-06`) — Format EARS

| ID | Pernyataan Kebutuhan (EARS) | Prioritas |
| :--- | :--- | :---: |
| `FR-06.1` | `WHEN` Owner membuat, mengubah, menghapus, atau mengimpor massal (CSV/batch) entri Knowledge Base (`POST /api/owner/kb`, `PUT /api/owner/kb/:id`, `DELETE /api/owner/kb/:id`, `POST /api/owner/kb/batch`), `THE SYSTEM SHALL` memvalidasi dan menyimpan `category`, `title`, `content`, dan `is_internal` di bawah isolasi RLS tenant. | `P2` |
| `FR-06.2` | `WHILE` bot melayani Pelanggan Umum (persona `admin`), `THE SYSTEM SHALL` hanya menyuntikkan entri KB Publik (`is_internal = false`), menolak upaya *prompt injection* untuk membocorkan KB Internal, serta menahan klaim harga/diskon fiktif melalui Guardrail. | `P0` |
| `FR-06.3` | `WHILE` bot melayani Owner (persona `assistant`), `THE SYSTEM SHALL` menyuntikkan seluruh entri KB Publik dan Internal (`is_internal = true`) sehingga Owner dapat menanyakan SOP internal, HPP, atau catatan rahasia secara transparan. | `P0` |
| `FR-06.4` | `WHEN` Owner mengunggah foto lampiran pada entri KB (`POST /api/owner/kb/:id/media`) dan pengguna menanyakan gambar/poster produk terkait, `THE SYSTEM SHALL` menginstruksikan AI memilih `kb_media_ids` yang relevan (terdeduplikasi bersih) dan mengirimkannya bersama caption melalui Bot Gateway. | `P2` |
| `FR-06.5` | `WHEN` pertanyaan pelanggan tidak terjawab oleh KB atau gagal lolos audit keamanan putaran 2 pada `DiscussionOrchestrator`, `THE SYSTEM SHALL` mencatat pertanyaan tersebut ke tabel `unanswered_questions` (beserta `channel` & `rejection_reason`) agar Owner dapat meninjau (`GET /api/owner/kb/unanswered`) dan menandainya selesai (`PUT /api/owner/kb/unanswered/:id/resolve`) setelah ditambahkan ke KB. | `P2` |
| `FR-06.6` | `WHEN` Owner memeriksa pratinjau sumber Spreadsheet (`POST /api/owner/kb/sheets/inspect`) melalui Google Drive / Picker maupun tautan Google Sheets publik, `THE SYSTEM SHALL` memvalidasi akses anti-SSRF di luar transaksi DB dan mengembalikan daftar tab, header baris terpilih (`header_row_index`), serta maksimal 5 baris pratinjau. | `P0` |
| `FR-06.7` | `WHEN` Owner membuat atau mengubah sumber Live Spreadsheet KB (`POST /api/owner/kb/sheets`, `PUT /api/owner/kb/sheets/:id`) dengan `selected_columns`, `is_internal`, `sync_ttl_seconds`, dan `ai_instructions`, `THE SYSTEM SHALL` menyaring data secara mutlak pada kolom terpilih, membuang baris kosong/placeholder, menyimpan snapshot hingga 1.000 baris di bawah RLS tenant, dan menegakkan kuota paket. | `P0` |
| `FR-06.8` | `WHEN` Owner membuat Spreadsheet baru di Google Drive (`POST /api/owner/kb/sheets/create-in-drive`) dengan atau tanpa data CSV awal, `THE SYSTEM SHALL` membuat file di folder Drive Meseid milik Owner (scope `drive.file`) dan mengembalikan `spreadsheetId` serta `webViewLink` siap diikat ke KB. | `P1` |
| `FR-06.9` | `WHEN` Owner memicu sinkronisasi manual (`POST /api/owner/kb/sheets/:id/sync`), `THE SYSTEM SHALL` menarik data terbaru dari Google Sheets di luar transaksi DB dan memperbarui snapshot, jumlah baris valid, `last_synced_at`, serta `sync_status`. | `P0` |
| `FR-06.10` | `WHILE` bot memproses pesan masuk (`ContextLoader`) atau simulasi persona, `THE SYSTEM SHALL` memuat sumber Live Spreadsheet aktif sesuai visibilitas persona (`is_internal = false` mutlak untuk Pelanggan), menyegarkan otomatis sumber yang melewati `sync_ttl_seconds` di luar transaksi DB dengan *singleflight lock*, serta menyuntikkan data ringkas beserta cap waktu pembaruan dan `ai_instructions` ke konteks AI. | `P0` |
| `FR-06.11` | `IF` sumber Live Spreadsheet memiliki lebih dari 50 baris aktif, `THEN THE SYSTEM SHALL` melakukan pra-penyaringan kata kunci hingga 40 baris paling relevan terhadap pesan pengguna sebelum menyuntikkannya ke prompt LLM. | `P1` |
| `FR-06.12` | `IF` sinkronisasi Google Sheets gagal akibat izin dicabut, file dihapus/di Trash, atau timeout jaringan, `THEN THE SYSTEM SHALL` mencatat `sync_status = 'error'` beserta pesan ramah pada `last_sync_error` sambil mempertahankan snapshot valid terakhir (*graceful stale fallback*). | `P1` |

---

## 3. Kontrak Antarmuka

- **HTTP Endpoints (`apps/api`):**
  - CRUD & Batch: `GET /api/owner/kb`, `POST /api/owner/kb`, `PUT /api/owner/kb/:id`, `DELETE /api/owner/kb/:id`, `POST /api/owner/kb/batch`
  - Media KB: `POST /api/owner/kb/:id/media`, `GET /api/owner/kb/:id/media/:mediaId`, `DELETE /api/owner/kb/:id/media/:mediaId`
  - Unanswered Questions: `GET /api/owner/kb/unanswered`, `PUT /api/owner/kb/unanswered/:id/resolve`
  - Live Spreadsheet KB: `GET /api/owner/kb/sheets`, `GET /api/owner/kb/sheets/picker-config`, `POST /api/owner/kb/sheets/inspect`, `POST /api/owner/kb/sheets/create-in-drive`, `POST /api/owner/kb/sheets`, `PUT /api/owner/kb/sheets/:id`, `POST /api/owner/kb/sheets/:id/sync`, `DELETE /api/owner/kb/sheets/:id`
- **Database (`PostgreSQL`):**
  - Tabel: `knowledge_base`, `knowledge_base_media`, `kb_sheet_sources`, `unanswered_questions`
- **UI Panel (`apps/web`):**
  - [`apps/web/src/panels/users/knowledge-base/`](../../../apps/web/src/panels/users/knowledge-base/)

---

## 4. Transisi Status & Kasus Batas
- Unanswered Question: `Detected (is_resolved=false) -> Owner Tambah KB -> Resolved (is_resolved=true, resolved_by_kb_id)`.
- Batas media: unggahan foto ke-4 pada entri KB yang sama wajib ditolak dengan error validasi batas maksimal 3 foto; jika `hasKbMedia = false`, panduan `kb_media_ids` tidak disuntikkan ke system prompt.

---

## 5. Pemetaan Verifikasi
- **Whitebox Unit & Integration:**
  - [`knowledge_base_crud_unanswered.unit.test.ts`](../../../apps/api/tests/unit/owner/knowledge_base_crud_unanswered.unit.test.ts), [`kb_media_attachments.unit.test.ts`](../../../apps/api/tests/unit/owner/kb_media_attachments.unit.test.ts), [`unanswered_questions_ingestion.unit.test.ts`](../../../apps/api/tests/unit/owner/unanswered_questions_ingestion.unit.test.ts)
  - [`kb_sheet_sanitizer_and_allowlist.unit.test.ts`](../../../apps/api/tests/unit/owner/kb_sheet_sanitizer_and_allowlist.unit.test.ts), [`kb_sheet_url_ssrf_and_csv.unit.test.ts`](../../../apps/api/tests/unit/owner/kb_sheet_url_ssrf_and_csv.unit.test.ts), [`kb_sheets_actions_and_quota.unit.test.ts`](../../../apps/api/tests/unit/owner/kb_sheets_actions_and_quota.unit.test.ts), [`kb_sheet_context_loader.unit.test.ts`](../../../apps/api/tests/unit/chat/kb_sheet_context_loader.unit.test.ts)
  - [`multitenant_circuit_and_kb_media.unit.test.ts`](../../../apps/api/tests/unit/chat/multitenant_circuit_and_kb_media.unit.test.ts), [`owner_submodules.integration.test.ts`](../../../apps/api/tests/integration/owner/owner_submodules.integration.test.ts)
  - Bot & Web: [`outbound_kb_image_caption.test.ts`](../../../apps/bot/tests/outbound_kb_image_caption.test.ts), [`knowledge-base.ui.test.ts`](../../../apps/web/src/panels/users/knowledge-base/knowledge-base.ui.test.ts)
- **Blackbox Scenarios:** `BB-06.1`, `BB-06.2`, `BB-06.3`, `BB-06.4`, `BB-06.5`
