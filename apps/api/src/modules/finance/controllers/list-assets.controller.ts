import type { Tx } from "../../../db/client";
import { successResponse } from "../../../logs";
import { listAssetsAction } from "../actions/list-assets.action";
import { handleFinanceControllerError } from "../helpers/finance-error.helper";

export async function listAssetsController({
  owner,
  query,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  query?: { asOf?: string; status?: "active" | "sold" | "disposed"; q?: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx((tx) =>
      listAssetsAction(tx, owner.id, {
        asOf: query?.asOf,
        status: query?.status,
        q: query?.q,
      })
    );
    return successResponse({ data }, "Daftar aset tetap dan jadwal penyusutan berhasil diambil");
  } catch (err: any) {
    return handleFinanceControllerError(set, err, "LIST_ASSETS_FAILED");
  }
}
