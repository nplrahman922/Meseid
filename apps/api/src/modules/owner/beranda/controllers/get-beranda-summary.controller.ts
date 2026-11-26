import type { Tx } from "../../../../db/client";
import { errorResponse, successResponse } from "../../../../logs";
import { getBerandaSummaryAction } from "../actions/get-beranda-summary.action";

/**
 * Controller untuk GET /api/owner/beranda/summary
 */
export async function getBerandaSummaryController({
  owner,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const summary = await runOwnerTx(async (tx) => {
      return await getBerandaSummaryAction(tx, owner.id);
    });
    return successResponse({ data: { summary } }, "Berhasil memuat ringkasan Beranda");
  } catch (err: any) {
    return errorResponse(set, "BERANDA_FETCH_FAILED", `Gagal memuat Beranda: ${err.message}`, 500);
  }
}
