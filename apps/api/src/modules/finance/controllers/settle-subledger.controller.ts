import type { Tx } from "../../../db/client";
import { successResponse } from "../../../logs";
import { settleSubledgerAction } from "../actions/settle-subledger.action";
import { updateSubledgerDueDateAction } from "../actions/update-subledger-due-date.action";
import { handleFinanceControllerError } from "../helpers/finance-error.helper";
import type { SettleSubledgerInput } from "../keuangan.types";

export async function settleSubledgerController({
  owner,
  body,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  body: SettleSubledgerInput;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx(async (tx) => {
      if (body.dueDate !== undefined && body.amount === undefined) {
        return await updateSubledgerDueDateAction(tx, owner.id, body.subledgerId, body.dueDate);
      }
      return await settleSubledgerAction(tx, owner.id, body);
    });
    return successResponse({ data }, "Operasi subledger berhasil disimpan");
  } catch (err: any) {
    return handleFinanceControllerError(set, err, "SETTLE_SUBLEDGER_FAILED");
  }
}
