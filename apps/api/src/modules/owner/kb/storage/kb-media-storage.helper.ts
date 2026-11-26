import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { KbMediaMimeType } from "../kb.types";

export const MAX_KB_MEDIA_BYTES = 5 * 1024 * 1024;
export const MAX_KB_MEDIA_PER_ENTRY = 3;

const ALLOWED_MIME_EXT: Record<KbMediaMimeType, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

export function getKbMediaStorageRoot(): string {
  return (
    process.env.KB_MEDIA_STORAGE_ROOT?.trim() ||
    path.resolve(process.cwd(), "storage", "kb-media")
  );
}

function resolveTenantSafeKbPath(ownerId: string, storageKey: string): string {
  const tenantRoot = path.resolve(getKbMediaStorageRoot(), ownerId);
  const fullPath = path.resolve(tenantRoot, storageKey);
  if (fullPath !== tenantRoot && !fullPath.startsWith(tenantRoot + path.sep)) {
    throw new Error("Akses path media KB ditolak (invalid storage key).");
  }
  return fullPath;
}

/**
 * Memvalidasi MIME type gambar KB & batas ukuran maksimal 5 MB.
 */
export function assertValidKbImage(mimeType: string, bytes: Uint8Array): KbMediaMimeType {
  const normalized = (mimeType || "").trim().toLowerCase().replace("image/jpg", "image/jpeg");
  if (!(normalized in ALLOWED_MIME_EXT)) {
    throw new Error("Format gambar tidak didukung (gunakan JPG, PNG, atau WEBP).");
  }
  if (!bytes || bytes.byteLength === 0) {
    throw new Error("Berkas gambar tidak boleh kosong.");
  }
  if (bytes.byteLength > MAX_KB_MEDIA_BYTES) {
    throw new Error("Ukuran gambar maksimal 5 MB per file.");
  }
  return normalized as KbMediaMimeType;
}

/**
 * Menyimpan file gambar entri KB secara terisolasi per `owner_id`.
 */
export async function saveKbMediaBinary(params: {
  ownerId: string;
  kbId: string;
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
}): Promise<{ storageKey: string; safeFileName: string; validMime: KbMediaMimeType; byteSize: number }> {
  const validMime = assertValidKbImage(params.mimeType, params.bytes);
  const ext = ALLOWED_MIME_EXT[validMime];
  const base = (params.fileName || "poster").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 60);
  const safeFileName = base.toLowerCase().endsWith(ext) ? base : `${base}${ext}`;
  const mediaToken = crypto.randomUUID().slice(0, 8);
  const storageKey = `${params.kbId}/${mediaToken}-${safeFileName}`;
  const absPath = resolveTenantSafeKbPath(params.ownerId, storageKey);

  await fs.mkdir(path.dirname(absPath), { recursive: true });
  await fs.writeFile(absPath, Buffer.from(params.bytes));
  return { storageKey, safeFileName, validMime, byteSize: params.bytes.byteLength };
}

export async function readKbMediaBinary(ownerId: string, storageKey: string): Promise<Uint8Array> {
  const absPath = resolveTenantSafeKbPath(ownerId, storageKey);
  const buf = await fs.readFile(absPath);
  return new Uint8Array(buf);
}

export async function deleteKbMediaBinary(ownerId: string, storageKey: string): Promise<void> {
  const absPath = resolveTenantSafeKbPath(ownerId, storageKey);
  await fs.unlink(absPath).catch(() => {});
}
