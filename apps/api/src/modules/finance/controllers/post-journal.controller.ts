import type { Tx } from "../../../db/client";
import { successResponse } from "../../../logs";
import { postJournalAction } from "../actions/post-journal.action";
import { handleFinanceControllerError } from "../helpers/finance-error.helper";
import type { PostJournalInput } from "../keuangan.types";

export async function postJournalController({
  owner,
  body,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  body: PostJournalInput;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx((tx) => postJournalAction(tx, owner.id, body));
    return successResponse({ data }, "Jurnal transaksi berhasil dicatat");
  } catch (err: any) {
    return handleFinanceControllerError(set, err, "POST_JOURNAL_FAILED");
  }
}
