import type { Tx } from "../../../db/client";
import { successResponse } from "../../../logs";
import { listAccountsAction } from "../actions/list-accounts.action";
import { handleFinanceControllerError } from "../helpers/finance-error.helper";

export async function listAccountsController({
  owner,
  query,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  query?: { type?: string; isCash?: string; activeOnly?: string; q?: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx((tx) =>
      listAccountsAction(tx, owner.id, {
        type: query?.type as any,
        isCash: query?.isCash === undefined ? undefined : query.isCash === "true",
        activeOnly: query?.activeOnly === undefined ? true : query.activeOnly !== "false",
        q: query?.q,
      })
    );
    return successResponse({ data }, "Daftar akun keuangan berhasil diambil");
  } catch (err: any) {
    return handleFinanceControllerError(set, err, "LIST_ACCOUNTS_FAILED");
  }
}
