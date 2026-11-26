import type { Tx } from "../../../db/client";
import { errorResponse, successResponse } from "../../../logs";
import { listDocumentsAction } from "../actions/list-documents.action";

export async function listDocumentsController({
  owner,
  query,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  query?: { kind?: "laporan" | "struk" | "lainnya"; syncStatus?: "current" | "outdated"; from?: string; to?: string; q?: string; limit?: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx((tx) =>
      listDocumentsAction(tx, owner.id, {
        kind: query?.kind,
        syncStatus: query?.syncStatus,
        from: query?.from,
        to: query?.to,
        q: query?.q,
        limit: query?.limit ? Number(query.limit) : undefined,
      })
    );
    return successResponse({ data }, "Daftar arsip dokumen berhasil diambil");
  } catch (err: any) {
    return errorResponse(set, "LIST_DOCUMENTS_FAILED", err?.message || "Gagal mengambil daftar dokumen", 400);
  }
}
