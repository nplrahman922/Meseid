import type { Tx } from "../../../db/client";
import { successResponse } from "../../../logs";
import { updateJournalAction } from "../actions/update-journal.action";
import { handleFinanceControllerError } from "../helpers/finance-error.helper";
import type { UpdateJournalInput } from "../keuangan.types";

export async function updateJournalController({
  owner,
  params,
  body,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  params: { id: string };
  body: UpdateJournalInput;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx((tx) =>
      updateJournalAction(tx, owner.id, params.id, body)
    );
    return successResponse({ data }, "Jurnal transaksi berhasil dikoreksi secara atomik");
  } catch (err: any) {
    return handleFinanceControllerError(set, err, "UPDATE_JOURNAL_FAILED");
  }
}
