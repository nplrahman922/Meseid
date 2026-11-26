import type { Tx } from "../../../db/client";
import { errorResponse } from "../../../logs";
import { downloadDocumentAction } from "../actions/download-document.action";

export async function downloadDocumentController({
  owner,
  params,
  query,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  params: { id: string };
  query?: { version?: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const versionNo = query?.version ? Number(query.version) : undefined;
    const file = await runOwnerTx((tx) =>
      downloadDocumentAction(tx, owner.id, params.id, versionNo)
    );
    return new Response(Buffer.from(file.bytes), {
      status: 200,
      headers: {
        "Content-Type": file.mime,
        "Content-Disposition": `attachment; filename="${file.fileName}"`,
        "X-Document-Version": String(file.versionNo),
        ...(file.checksum ? { "X-Document-Checksum": file.checksum } : {}),
      },
    });
  } catch (err: any) {
    const msg = err?.message || "Gagal mengunduh dokumen";
    const status = msg.toLowerCase().includes("tidak ditemukan") ? 404 : 400;
    return errorResponse(set, status === 404 ? "NOT_FOUND" : "DOWNLOAD_FAILED", msg, status);
  }
}
