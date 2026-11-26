import { Tx } from "../../../../db/client";
import { errorResponse } from "../../../../logs";
import { readKbMediaAction } from "../actions/read-kb-media.action";

/**
 * Controller untuk GET /api/owner/kb/:id/media/:mediaId (preview gambar terautentikasi milik Owner).
 */
export async function serveKbMediaController({
  params,
  owner,
  runOwnerTx,
  set,
}: {
  params: { id: string; mediaId: string };
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const file = await runOwnerTx(async (tx) => {
      return await readKbMediaAction(tx, owner.id, params.id, params.mediaId);
    });
    if (!file) {
      return errorResponse(set, "NOT_FOUND", "Foto knowledge base tidak ditemukan.", 404);
    }
    return new Response(Buffer.from(file.bytes), {
      status: 200,
      headers: {
        "Content-Type": file.record.mime_type,
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (err: any) {
    return errorResponse(set, "NOT_FOUND", err?.message || "Gagal membaca foto KB.", 404);
  }
}
