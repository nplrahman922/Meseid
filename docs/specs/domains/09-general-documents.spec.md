# Spesifikasi Domain 09: Dokumen Umum & Kwitansi AI-First

> **Dokumen:** `docs/specs/domains/09-general-documents.spec.md`  
> **Cakupan Requirement:** `FR-12` (Pembuatan Dokumen/Kwitansi AI-First, Snapshot Versioning, Revert & Pengiriman Lampiran)  
> **Aktor:** `ACT-03` (Owner Pro), `ACT-04` (Pelanggan Umum — Ditolak)

---

## 1. Ringkasan Domain & Aturan Bisnis Mutlak (*Invariants*)

Domain ini (khusus paket **Pro**) memungkinkan Owner membuat, menyunting, mengembalikan versi (*snapshot versioning*), mengunduh, serta mengirimkan dokumen bisnis umum (kwitansi, invoice, surat penawaran, nota) melalui antarmuka web maupun percakapan dengan Asisten AI.

**Invariants:**
- Hanya dapat diakses oleh Owner dengan langganan Pro aktif; akun Free diblokir (`HTTP 403`) dan Pelanggan Umum (persona `admin`) dilarang membuat maupun mengambil dokumen internal Owner.
- Setiap kali isi dokumen dibuat, diubah (`PATCH /:id/fields`), atau dikembalikan (`POST /:id/revert`), trigger `trigger_set_document_version_no` otomatis menaikkan `version_no` secara berurutan di tabel `document_versions` tanpa menghapus riwayat versi lama.
- Jika field wajib kwitansi/dokumen masih kurang saat diminta via chat, sistem merangkum seluruh field yang kurang dalam satu pesan terstruktur (`buildCanonicalSnapshot`) dan membedakan prefix error dokumen dari error transaksi kas.

---

## 2. Kebutuhan Fungsional (`FR-12`) — Format EARS

| ID | Pernyataan Kebutuhan (EARS) | Prioritas |
| :--- | :--- | :---: |
| `FR-12.1` | `WHEN` Owner Pro meminta pembuatan kwitansi atau dokumen bisnis melalui chat Asisten (tool `doc_create_from_template`) atau Dashboard (`POST /api/owner/dokumen/templates`), `THE SYSTEM SHALL` merender berkas (PDF/DOCX), menyimpannya ke `documents` & `document_versions` (`v1`), dan mengirimkan berkas lampiran kembali ke chat Owner melalui `OutboundDocumentAttachments` pada Bot Gateway. | `P2` |
| `FR-12.2` | `WHEN` Owner menyunting field dokumen (`PATCH /api/owner/dokumen/:id/fields`) atau mengembalikan ke versi sebelumnya (`POST /api/owner/dokumen/:id/revert`) dengan proteksi Redis lock, `THE SYSTEM SHALL` membuat snapshot versi baru (`v2`, `v3`, ...) dengan seluruh riwayat versi terdahulu tetap dapat diunduh melalui `GET /api/owner/dokumen/:id/download?version=<n>`. | `P2` |
| `FR-12.3` | `IF` Pelanggan Umum mencoba membuat, membaca, atau mengunduh arsip dokumen bisnis Owner melalui chat bot atau API, `THEN THE SYSTEM SHALL` menolak permintaan dan menjaga isolasi dokumen per tenant (`owner_id`). | `P1` |

---

## 3. Kontrak Antarmuka

- **HTTP Endpoints (`apps/api` — prefix `/api/owner/dokumen`):**
  - Workspace: `GET /workspace/status`, `POST /workspace/init`, `PUT /workspace/bind`, `POST /workspace/resync`
  - Dokumen: `GET /`, `POST /export-finance`, `GET /:id/download`, `POST /templates`, `PATCH /:id/fields`, `POST /:id/revert`
- **Database (`PostgreSQL`):**
  - Tabel: `documents`, `document_versions`
  - Trigger: `trigger_set_document_version_no`
- **UI Panel (`apps/web`):**
  - [`apps/web/src/panels/users/dokumen/`](../../../apps/web/src/panels/users/dokumen/)

---

## 4. Transisi Status & Kasus Batas
- Siklus Dokumen: `v1 Created (sync_status='current') -> Fields Patched (v2) -> [Optional: Revert to v1 -> v3] -> Outdated Flag saat transaksi sumber berubah`.
- Kasus batas: Kegagalan tool `doc_*` wajib menampilkan pesan kontekstual Dokumen (bukan pesan kegagalan pembukuan kas).

---

## 5. Pemetaan Verifikasi
- **Whitebox Unit & Integration:**
  - [`doc_receipt_ai_first.unit.test.ts`](../../../apps/api/tests/unit/documents/doc_receipt_ai_first.unit.test.ts)
  - [`general_docs_fase6.integration.test.ts`](../../../apps/api/tests/integration/documents/general_docs_fase6.integration.test.ts), [`pro_finance_documents_lock.integration.test.ts`](../../../apps/api/tests/integration/billing/pro_finance_documents_lock.integration.test.ts)
  - Bot & Web: [`outbound_document_attachments.test.ts`](../../../apps/bot/tests/whatsapp/outbound_document_attachments.test.ts), [`dokumen.ui.test.ts`](../../../apps/web/src/panels/users/dokumen/dokumen.ui.test.ts)
- **Blackbox Scenarios:** `BB-12.1`, `BB-12.2`, `BB-12.3`
