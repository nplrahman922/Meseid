import { withOwnerContext, type Tx } from "../../../db/client";
import { withDocumentLock } from "../general/doc-lock.helper";
import {
  applySnapshotPatch,
  type GeneralDocSnapshot,
} from "../general/doc-templates.registry";
import {
  renderAndSaveDocVersion,
  resolveOutputFormatFromMime,
  type GeneralDocOutputFormat,
} from "../general/doc-version-persister.helper";

export interface PatchDocumentFieldsInput {
  documentId: string;
  fields: Record<string, any>;
  title?: string;
  outputFormat?: GeneralDocOutputFormat;
  changeNote?: string;
}

/**
 * Memperbarui sebagian field JSON snapshot dokumen dan merender versi baru `v(N+1)` tanpa menimpa versi lama.
 */
export async function patchDocumentFieldsAction(
  tx: Tx,
  ownerId: string,
  input: PatchDocumentFieldsInput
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
  if (!doc.snapshot_json) {
    throw new Error("Dokumen ini bukan dokumen template bersnapshot JSON yang dapat di-patch.");
  }

  const [maxRow] = await tx<{ next_v: number }[]>`
    SELECT COALESCE(MAX(version_no), 0) + 1 AS next_v
    FROM document_versions
    WHERE document_id = ${input.documentId}::uuid;
  `;

  const { next, diff } = applySnapshotPatch(doc.snapshot_json, input.fields || {});
  if (diff.length === 0 && !input.title) {
    throw new Error("Tidak ada perubahan field pada dokumen.");
  }

  const versionNo = maxRow?.next_v ?? 2;
  const outputFormat = resolveOutputFormatFromMime(doc.mime, input.outputFormat);

  return renderAndSaveDocVersion({
    tx,
    ownerId,
    documentId: input.documentId,
    versionNo,
    snapshot: next,
    outputFormat,
    diffSummary: diff,
    changeNote:
      input.changeNote?.trim() ||
      `Patch v${versionNo}: ${diff.map((d) => d.path).join(", ") || "judul"}`,
    isNewDocument: false,
    title: input.title,
  });
}

/**
 * Wrapper dengan Redis Distributed Lock per `document_id` (dan fallback mutex lokal) di luar transaksi DB (TC-MCP-58).
 */
export async function patchDocumentFieldsLocked(
  ownerId: string,
  userId: string,
  input: PatchDocumentFieldsInput,
  lockOptions?: { forceInProcessOnly?: boolean }
) {
  return withDocumentLock(
    input.documentId,
    () =>
      withOwnerContext(ownerId, userId, (tx) =>
        patchDocumentFieldsAction(tx, ownerId, input)
      ),
    lockOptions
  );
}
