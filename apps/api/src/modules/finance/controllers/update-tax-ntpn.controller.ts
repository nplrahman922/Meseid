import type { Tx } from "../../../db/client";
import { successResponse } from "../../../logs";
import { updateTaxNtpnAction } from "../actions/update-tax-ntpn.action";
import { handleFinanceControllerError } from "../helpers/finance-error.helper";
import type { UpdateTaxNtpnInput } from "../keuangan.types";

export async function updateTaxNtpnController({
  owner,
  body,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  body: UpdateTaxNtpnInput;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx((tx) => updateTaxNtpnAction(tx, owner.id, body));
    return successResponse({ data }, "Status setor dan NTPN pajak berhasil diperbarui");
  } catch (err: any) {
    return handleFinanceControllerError(set, err, "UPDATE_TAX_NTPN_FAILED");
  }
}
