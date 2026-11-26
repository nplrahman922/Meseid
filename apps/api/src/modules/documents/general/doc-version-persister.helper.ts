import { appSql, type Tx } from "../../../db/client";
import { saveDocumentBinary, uploadArchiveToDriveIfConnected } from "../storage/document-storage.adapter";
import { buildGeneralDocDocx } from "./doc-docx.builder";
import { renderGeneralDocPdf } from "./doc-pdf.renderer";
import type { GeneralDocSnapshot, SnapshotDiffEntry } from "./doc-templates.registry";

const PDF_MIME = "application/pdf";
const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export type GeneralDocOutputFormat = "pdf" | "docx";

export function resolveOutputFormatFromMime(mime?: string | null, requested?: GeneralDocOutputFormat): GeneralDocOutputFormat {
  if (requested === "pdf" || requested === "docx") return requested;
  return mime === DOCX_MIME ? "docx" : "pdf";
}

export async function renderAndSaveDocVersion(params: {
  tx: Tx;
  ownerId: string;
  documentId: string;
  versionNo: number;
  snapshot: GeneralDocSnapshot;
  outputFormat: GeneralDocOutputFormat;
  diffSummary: SnapshotDiffEntry[] | null;
  changeNote: string;
  isNewDocument: boolean;
  title?: string;
}) {
  const { tx, ownerId, documentId, versionNo, snapshot, outputFormat, diffSummary, changeNote } = params;
  const mime = outputFormat === "docx" ? DOCX_MIME : PDF_MIME;
  const safeNum = snapshot.docNumber.replace(/[^a-zA-Z0-9_-]+/g, "-");
  const fileName = `${snapshot.templateKey}_${safeNum}_v${versionNo}.${outputFormat}`;

  const bytes =
    outputFormat === "docx"
      ? buildGeneralDocDocx(snapshot, versionNo)
      : await renderGeneralDocPdf(snapshot, versionNo);

  const stored = await saveDocumentBinary(ownerId, documentId, versionNo, fileName, bytes);
  const fiscalYear = Number((snapshot.issueDate || "").slice(0, 4)) || new Date().getFullYear();
  const driveRes = await uploadArchiveToDriveIfConnected(tx, ownerId, fiscalYear, fileName, mime, bytes);

  const docTitle =
    params.title?.trim() ||
    `${snapshot.templateKey.toUpperCase()} ${snapshot.docNumber} - ${snapshot.recipient.name}`;
  const periodDate = snapshot.issueDate;

  if (params.isNewDocument) {
    await tx`
      INSERT INTO documents (
        id, owner_id, kind, title, drive_file_id, mime,
        period_start, period_end, template_key, snapshot_json, sync_status
      )
      VALUES (
        ${documentId}::uuid,
        ${ownerId}::uuid,
        ${snapshot.templateKey},
        ${docTitle},
        ${driveRes?.driveFileId || `local:${documentId}`},
        ${mime},
        ${periodDate}::date,
        ${periodDate}::date,
        ${snapshot.templateKey},
        ${appSql.json(snapshot as any)},
        'current'
      );
    `;
  } else {
    await tx`
      UPDATE documents
      SET title = ${params.title?.trim() || docTitle},
          mime = ${mime},
          drive_file_id = COALESCE(${driveRes?.driveFileId ?? null}, drive_file_id),
          snapshot_json = ${appSql.json(snapshot as any)},
          sync_status = 'current',
          updated_at = now()
      WHERE id = ${documentId}::uuid
        AND owner_id = ${ownerId}::uuid;
    `;
  }

  await tx`
    INSERT INTO document_versions (
      document_id, version_no, drive_revision_id, checksum,
      local_storage_key, mime, file_name, byte_size,
      snapshot_json, diff_summary, change_note
    )
    VALUES (
      ${documentId}::uuid,
      ${versionNo},
      ${driveRes?.uploaded ? driveRes.driveFileId : null},
      ${stored.sha256Checksum},
      ${stored.storageKey},
      ${mime},
      ${fileName},
      ${stored.byteSize},
      ${appSql.json(snapshot as any)},
      ${diffSummary ? appSql.json(diffSummary as any) : null},
      ${changeNote}
    );
  `;

  return {
    documentId,
    versionNo,
    title: params.title?.trim() || docTitle,
    kind: snapshot.templateKey,
    templateKey: snapshot.templateKey,
    fileName,
    mime,
    byteSize: stored.byteSize,
    checksum: stored.sha256Checksum,
    snapshot,
    diffSummary,
    driveWebViewLink: driveRes?.webViewLink ?? null,
    driveFolderWebViewLink: driveRes?.folderWebViewLink ?? null,
  };
}
