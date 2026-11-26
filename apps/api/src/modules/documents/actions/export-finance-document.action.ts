import crypto from "node:crypto";
import type { Tx } from "../../../db/client";
import { loadFinanceExportSnapshot } from "../renderers/finance-export-data.loader";
import { renderFinancePdfReport, resolveReportGranularity } from "../renderers/finance-pdf.renderer";
import { renderFinanceXlsxReport } from "../renderers/finance-xlsx.renderer";
import {
  saveDocumentBinary,
  uploadArchiveToDriveIfConnected,
  type DriveArchiveUploadDeps,
} from "../storage/document-storage.adapter";
import type { ExportFinanceDocumentInput } from "../dokumen.types";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const PDF_MIME = "application/pdf";

export interface ExportFinanceDeps {
  driveUploadDeps?: DriveArchiveUploadDeps;
}

/**
 * Mengekspor Laporan Keuangan rentang `Tanggal A..B` menjadi `.pdf` (4 skala) atau `.xlsx` (15 tab).
 * Menyimpan tiap revisi periode yang sama sebagai `v1 -> v2 -> v3` tanpa menimpa snapshot `v1` lama,
 * serta memisahkan periode berbeda (Oktober vs November) menjadi entri dokumen tersendiri.
 */
export async function exportFinanceDocumentAction(
  tx: Tx,
  ownerId: string,
  input: ExportFinanceDocumentInput,
  deps: ExportFinanceDeps = {}
) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.periodStart) || !/^\d{4}-\d{2}-\d{2}$/.test(input.periodEnd)) {
    throw new Error("Format tanggal wajib YYYY-MM-DD.");
  }
  if (input.periodEnd < input.periodStart) {
    throw new Error("periodEnd tidak boleh lebih awal dari periodStart.");
  }

  const reportScope = input.reportScope || "paket_lengkap";
  const mime = input.format === "xlsx" ? XLSX_MIME : PDF_MIME;
  const granularity = resolveReportGranularity(input.periodStart, input.periodEnd, input.granularity);
  const fiscalYear = Number(input.periodEnd.slice(0, 4));

  const snapshot = await loadFinanceExportSnapshot(tx, ownerId, input.periodStart, input.periodEnd);
  const bytes =
    input.format === "xlsx"
      ? await renderFinanceXlsxReport(snapshot)
      : (await renderFinancePdfReport(snapshot, input)).bytes;

  const title = `Laporan Keuangan ${snapshot.businessName} (${input.periodStart} s.d. ${input.periodEnd})`;
  const ext = input.format === "xlsx" ? "xlsx" : "pdf";
  const baseFileName = `Laporan_${input.periodStart}_${input.periodEnd}_${granularity}.${ext}`;

  const [existingDoc] = await tx<{ id: string }[]>`
    SELECT id::text AS id
    FROM documents
    WHERE owner_id = ${ownerId}::uuid
      AND kind = 'laporan'
      AND period_start = ${input.periodStart}::date
      AND period_end = ${input.periodEnd}::date
      AND mime = ${mime}
      AND COALESCE(report_scope, 'paket_lengkap') = ${reportScope}
    LIMIT 1
    FOR UPDATE;
  `;

  const documentId = existingDoc?.id || crypto.randomUUID();
  let nextVersionNo = 1;

  if (existingDoc) {
    const [maxV] = await tx<{ next_v: number }[]>`
      SELECT COALESCE(MAX(version_no), 0) + 1 AS next_v
      FROM document_versions
      WHERE document_id = ${documentId}::uuid;
    `;
    nextVersionNo = maxV?.next_v ?? 1;
  }

  const versionFileName = baseFileName.replace(`.${ext}`, `_v${nextVersionNo}.${ext}`);
  const stored = await saveDocumentBinary(ownerId, documentId, nextVersionNo, versionFileName, bytes);
  const driveRes = await uploadArchiveToDriveIfConnected(
    tx,
    ownerId,
    fiscalYear,
    versionFileName,
    mime,
    bytes,
    deps.driveUploadDeps
  );

  if (!existingDoc) {
    await tx`
      INSERT INTO documents (
        id, owner_id, kind, title, drive_file_id, mime,
        period_start, period_end, period_granularity, report_scope, sync_status
      )
      VALUES (
        ${documentId}::uuid,
        ${ownerId}::uuid,
        'laporan',
        ${title},
        ${driveRes.driveFileId},
        ${mime},
        ${input.periodStart}::date,
        ${input.periodEnd}::date,
        ${granularity},
        ${reportScope},
        'current'
      );
    `;
  } else {
    await tx`
      UPDATE documents
      SET drive_file_id = ${driveRes.driveFileId},
          period_granularity = ${granularity},
          sync_status = 'current',
          updated_at = now()
      WHERE id = ${documentId}::uuid AND owner_id = ${ownerId}::uuid;
    `;
  }

  const [insertedVersion] = await tx<any[]>`
    INSERT INTO document_versions (
      document_id, version_no, drive_revision_id, checksum,
      local_storage_key, mime, file_name, byte_size
    )
    VALUES (
      ${documentId}::uuid,
      ${nextVersionNo},
      ${driveRes.uploaded ? driveRes.driveFileId : null},
      ${stored.sha256Checksum},
      ${stored.storageKey},
      ${mime},
      ${versionFileName},
      ${stored.byteSize}
    )
    RETURNING id::text AS id, version_no, checksum, file_name, byte_size, created_at;
  `;

  return {
    documentId,
    title,
    format: input.format,
    granularity,
    reportScope,
    mime,
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    versionNo: insertedVersion.version_no,
    checksum: insertedVersion.checksum,
    fileName: insertedVersion.file_name,
    byteSize: insertedVersion.byte_size,
    driveUploaded: driveRes.uploaded,
    driveFileId: driveRes.driveFileId,
    driveWebViewLink: driveRes.webViewLink || null,
    driveFolderWebViewLink: driveRes.folderWebViewLink || null,
    localStorageKey: stored.storageKey,
  };
}
