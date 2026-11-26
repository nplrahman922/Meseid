import { Tx } from "../../../../db/client";
import { successResponse, handleOwnerValidationError, errorResponse } from "../../../../logs";
import { uploadKbMediaAction } from "../actions/upload-kb-media.action";

/**
 * Controller untuk POST /api/owner/kb/:id/media (mendukung JSON base64 maupun multipart FormData).
 */
export async function uploadKbMediaController({
  params,
  body,
  owner,
  runOwnerTx,
  set,
}: {
  params: { id: string };
  body: any;
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  let fileName = "";
  let mimeType = "";
  let bytes: Uint8Array | null = null;
  let altDescription: string | undefined;

  if (body?.file && typeof body.file?.arrayBuffer === "function") {
    const ab = await body.file.arrayBuffer();
    bytes = new Uint8Array(ab);
    fileName = String(body.file.name || "poster.jpg");
    mimeType = String(body.file.type || "");
    altDescription = typeof body.alt_description === "string" ? body.alt_description : undefined;
  } else if (body?.data_base64) {
    const raw = String(body.data_base64).replace(/^data:[^;]+;base64,/, "");
    bytes = new Uint8Array(Buffer.from(raw, "base64"));
    fileName = String(body.file_name || "poster.jpg");
    mimeType = String(body.mime_type || "");
    altDescription = typeof body.alt_description === "string" ? body.alt_description : undefined;
  }

  if (!bytes || bytes.byteLength === 0) {
    return handleOwnerValidationError(set, "File gambar wajib diunggah.", "file");
  }

  try {
    const media = await runOwnerTx(async (tx) => {
      return await uploadKbMediaAction(tx, owner.id, params.id, {
        fileName,
        mimeType,
        bytes,
        altDescription,
      });
    });

    set.status = 201;
    return successResponse({ media }, "Foto lampiran knowledge base berhasil diunggah.");
  } catch (err: any) {
    const msg = err?.message || "Gagal mengunggah foto knowledge base.";
    const status = msg.toLowerCase().includes("tidak ditemukan") ? 404 : 400;
    return errorResponse(set, status === 404 ? "NOT_FOUND" : "UPLOAD_FAILED", msg, status);
  }
}
