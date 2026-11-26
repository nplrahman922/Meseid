import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { Tx } from "../../../db/client";
import {
  resolveOwnerWorkspaceAuth,
  uploadDriveBinaryFile,
} from "../../../adapters/google-workspace";

export function getDocumentStorageRoot(): string {
  return (
    process.env.DOCUMENT_STORAGE_ROOT?.trim() ||
    path.resolve(process.cwd(), "storage", "documents")
  );
}

function resolveTenantSafePath(ownerId: string, relativeKey: string): string {
  const tenantRoot = path.resolve(getDocumentStorageRoot(), ownerId);
  const fullPath = path.resolve(tenantRoot, relativeKey);
  if (fullPath !== tenantRoot && !fullPath.startsWith(tenantRoot + path.sep)) {
    throw new Error("Akses path penyimpanan ditolak (invalid storage key).");
  }
  return fullPath;
}

/**
 * Menyimpan file biner versi dokumen ke disk terisolasi per `owner_id` (Metadata Only di DB)
 * serta menghitung SHA-256 checksum untuk integritas arsip statis `v1 -> v2 -> v3`.
 */
export async function saveDocumentBinary(
  ownerId: string,
  documentId: string,
  versionNo: number,
  fileName: string,
  content: Uint8Array | Buffer
): Promise<{
  storageKey: string;
  absolutePath: string;
  sha256Checksum: string;
  byteSize: number;
}> {
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storageKey = path.join(documentId, `v${versionNo}-${safeName}`);
  const absPath = resolveTenantSafePath(ownerId, storageKey);

  await fs.mkdir(path.dirname(absPath), { recursive: true });
  const buf = Buffer.from(content);
  await fs.writeFile(absPath, buf);

  const sha256Checksum = crypto.createHash("sha256").update(buf).digest("hex");
  return {
    storageKey: storageKey.replace(/\\/g, "/"),
    absolutePath: absPath,
    sha256Checksum,
    byteSize: buf.byteLength,
  };
}

export async function readDocumentBinary(
  ownerId: string,
  storageKey: string
): Promise<Uint8Array> {
  const absPath = resolveTenantSafePath(ownerId, storageKey);
  const buf = await fs.readFile(absPath);
  return new Uint8Array(buf);
}

export interface DriveArchiveUploadDeps {
  resolveAuth?: typeof resolveOwnerWorkspaceAuth;
  uploadBinary?: typeof uploadDriveBinaryFile;
}

/**
 * Mengunggah salinan arsip ke Folder 05 Google Drive bila Owner sudah memberi izin `drive.file`.
 * Jika Drive belum terhubung, ekspor lokal tetap sukses (Hybrid Fallback TC-MCP-19).
 */
export async function uploadArchiveToDriveIfConnected(
  tx: Tx,
  ownerId: string,
  fiscalYear: number,
  fileName: string,
  mimeType: string,
  content: Uint8Array | Buffer,
  deps: DriveArchiveUploadDeps = {}
): Promise<{ uploaded: boolean; driveFileId: string; webViewLink?: string; folderWebViewLink?: string }> {
  const resolveAuth = deps.resolveAuth ?? resolveOwnerWorkspaceAuth;
  const uploadBinary = deps.uploadBinary ?? uploadDriveBinaryFile;

  const auth = await resolveAuth(tx, ownerId);
  if (!auth.ok || !auth.data) {
    return { uploaded: false, driveFileId: `local:${crypto.randomUUID()}` };
  }

  const [binding] = await tx<{ export_folder_id: string | null; drive_root_folder_id: string | null }[]>`
    SELECT export_folder_id, drive_root_folder_id
    FROM finance_sheet_bindings
    WHERE owner_id = ${ownerId}::uuid AND fiscal_year = ${fiscalYear}
    LIMIT 1;
  `;

  const targetFolderId = binding?.export_folder_id || binding?.drive_root_folder_id;
  if (!targetFolderId) {
    return { uploaded: false, driveFileId: `local:${crypto.randomUUID()}` };
  }
  const folderWebViewLink = `https://drive.google.com/drive/folders/${targetFolderId}`;

  const upRes = await uploadBinary(auth.data.accessToken, {
    name: fileName,
    mimeType,
    parentFolderId: targetFolderId,
    content,
  });

  if (!upRes.ok || !upRes.data) {
    return { uploaded: false, driveFileId: `local:${crypto.randomUUID()}` };
  }

  return {
    uploaded: true,
    driveFileId: upRes.data.id,
    webViewLink: upRes.data.webViewLink,
    folderWebViewLink,
  };
}

export function formatDriveArchiveLinksFooter(
  fileLink?: string | null,
  folderLink?: string | null
): string {
  const lines: string[] = [];
  if (fileLink) lines.push(`File Drive: ${fileLink}`);
  if (folderLink) lines.push(`Folder Arsip Drive: ${folderLink}`);
  return lines.length > 0 ? `\n${lines.join("\n")}` : "";
}
