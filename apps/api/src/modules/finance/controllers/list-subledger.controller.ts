import type { Tx } from "../../../db/client";
import { successResponse } from "../../../logs";
import { listSubledgerAction } from "../actions/list-subledger.action";
import { handleFinanceControllerError } from "../helpers/finance-error.helper";

export async function listSubledgerController({
  owner,
  query,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  query?: { partyType?: "customer" | "supplier"; status?: string; q?: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx((tx) =>
      listSubledgerAction(tx, owner.id, {
        partyType: query?.partyType,
        status: query?.status,
        q: query?.q,
      })
    );
    return successResponse({ data }, "Daftar subledger utang/piutang berhasil diambil");
  } catch (err: any) {
    return handleFinanceControllerError(set, err, "LIST_SUBLEDGER_FAILED");
  }
}
