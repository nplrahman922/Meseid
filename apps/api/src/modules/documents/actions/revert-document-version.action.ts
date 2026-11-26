import { withOwnerContext, type Tx } from "../../../db/client";
import { withDocumentLock } from "../general/doc-lock.helper";
import {
  computeSnapshotDiff,
  type GeneralDocSnapshot,
} from "../general/doc-templates.registry";
import {
  renderAndSaveDocVersion,
  resolveOutputFormatFromMime,
  type GeneralDocOutputFormat,
} from "../general/doc-version-persister.helper";

export interface RevertDocumentVersionInput {
  documentId: string;
  targetVersionNo: number;
  outputFormat?: GeneralDocOutputFormat;
}

/**
 * Mengembalikan state dokumen ke snapshot versi `targetVersionNo` dengan membuat versi BARU `v(N+1)` (append-only, TC-MCP-59)
 * sehingga riwayat versi lama (`v2`, dst.) tetap tersimpan utuh dan bisa di-unduh kapan saja.
 */
export async function revertDocumentVersionAction(
  tx: Tx,
  ownerId: string,
  input: RevertDocumentVersionInput
) {
  const [doc] = await tx<{
    id: string;
    mime: string;
    title: string;
    snapshot_json: GeneralDocSnapshot | null;
  }[]>`
    SELECT id::text AS id, mime, title, snapshot_json
    FROM documents
    WHERE id = ${input.documentId}::uuid
      AND owner_id = ${ownerId}::uuid
    LIMIT 1
    FOR UPDATE;
  `;

  if (!doc) {
    throw new Error("Dokumen tidak ditemukan atau bukan milik Anda.");
  }

  const [targetRow] = await tx<{
    version_no: number;
    snapshot_json: GeneralDocSnapshot | null;
  }[]>`
    SELECT version_no, snapshot_json
    FROM document_versions
    WHERE document_id = ${input.documentId}::uuid
      AND version_no = ${input.targetVersionNo}
    LIMIT 1;
  `;

  if (!targetRow || !targetRow.snapshot_json) {
    throw new Error(`Snapshot versi v${input.targetVersionNo} tidak ditemukan untuk dokumen ini.`);
  }

  const [maxRow] = await tx<{ next_v: number }[]>`
    SELECT COALESCE(MAX(version_no), 0) + 1 AS next_v
    FROM document_versions
    WHERE document_id = ${input.documentId}::uuid;
  `;

  const nextVersionNo = maxRow?.next_v ?? 2;
  const diff = doc.snapshot_json
    ? computeSnapshotDiff(doc.snapshot_json, targetRow.snapshot_json)
    : null;
  const outputFormat = resolveOutputFormatFromMime(doc.mime, input.outputFormat);

  const saved = await renderAndSaveDocVersion({
    tx,
    ownerId,
    documentId: input.documentId,
    versionNo: nextVersionNo,
    snapshot: targetRow.snapshot_json,
    outputFormat,
    diffSummary: diff,
    changeNote: `Revert ke snapshot v${input.targetVersionNo} (tersimpan sebagai v${nextVersionNo})`,
    isNewDocument: false,
  });

  return {
    ...saved,
    revertedFromVersion: input.targetVersionNo,
  };
}

/**
 * Wrapper terproteksi Redis Lock per `document_id` untuk operasi revert.
 */
export async function revertDocumentVersionLocked(
  ownerId: string,
  userId: string,
  input: RevertDocumentVersionInput,
  lockOptions?: { forceInProcessOnly?: boolean }
) {
  return withDocumentLock(
    input.documentId,
    () =>
      withOwnerContext(ownerId, userId, (tx) =>
        revertDocumentVersionAction(tx, ownerId, input)
      ),
    lockOptions
  );
}
