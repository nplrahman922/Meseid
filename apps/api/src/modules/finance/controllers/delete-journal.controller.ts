import type { Tx } from "../../../db/client";
import { successResponse } from "../../../logs";
import { deleteJournalAction } from "../actions/delete-journal.action";
import { handleFinanceControllerError } from "../helpers/finance-error.helper";

export async function deleteJournalController({
  owner,
  params,
  query,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  params: { id: string };
  query?: { reason?: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx((tx) =>
      deleteJournalAction(tx, owner.id, params.id, query?.reason)
    );
    return successResponse({ data }, "Jurnal berhasil dibatalkan melalui jurnal pembalik");
  } catch (err: any) {
    return handleFinanceControllerError(set, err, "DELETE_JOURNAL_FAILED");
  }
}
