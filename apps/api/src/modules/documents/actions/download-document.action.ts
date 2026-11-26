import type { Tx } from "../../../db/client";
import { readDocumentBinary } from "../storage/document-storage.adapter";

/**
 * Mengunduh file biner dokumen (`v1` / `v2` / terbaru) dari penyimpanan terisolasi milik Owner (RLS checked).
 */
export async function downloadDocumentAction(
  tx: Tx,
  ownerId: string,
  documentId: string,
  versionNo?: number
): Promise<{
  bytes: Uint8Array;
  fileName: string;
  mime: string;
  versionNo: number;
  checksum: string | null;
}> {
  const [doc] = await tx<any[]>`
    SELECT id::text AS id, title, mime
    FROM documents
    WHERE id = ${documentId}::uuid AND owner_id = ${ownerId}::uuid
    LIMIT 1;
  `;

  if (!doc) {
    throw new Error("Dokumen tidak ditemukan atau bukan milik usaha ini.");
  }

  const [versionRow] = await tx<any[]>`
    SELECT version_no, local_storage_key, mime, file_name, checksum
    FROM document_versions
    WHERE document_id = ${documentId}::uuid
      AND (${versionNo ?? null}::integer IS NULL OR version_no = ${versionNo ?? null}::integer)
    ORDER BY version_no DESC
    LIMIT 1;
  `;

  if (!versionRow || !versionRow.local_storage_key) {
    throw new Error("File biner versi dokumen yang diminta tidak tersedia.");
  }

  const bytes = await readDocumentBinary(ownerId, versionRow.local_storage_key);
  const ext = (versionRow.mime || doc.mime).includes("spreadsheetml") ? "xlsx" : "pdf";
  const fileName = versionRow.file_name || `${doc.title.replace(/[^a-zA-Z0-9._-]/g, "_")}_v${versionRow.version_no}.${ext}`;

  return {
    bytes,
    fileName,
    mime: versionRow.mime || doc.mime,
    versionNo: versionRow.version_no,
    checksum: versionRow.checksum ?? null,
  };
}
