import type { Tx } from "../../../db/client";
import { successResponse } from "../../../logs";
import { verifyEvidenceAction } from "../actions/verify-evidence.action";
import { handleFinanceControllerError } from "../helpers/finance-error.helper";
import type { VerifyEvidenceInput } from "../keuangan.types";

export async function verifyEvidenceController({
  owner,
  params,
  body,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  params: { id: string };
  body: VerifyEvidenceInput;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx((tx) =>
      verifyEvidenceAction(tx, owner.id, params.id, body)
    );
    return successResponse({ data }, "Status bukti transaksi berhasil diperbarui");
  } catch (err: any) {
    return handleFinanceControllerError(set, err, "VERIFY_EVIDENCE_FAILED");
  }
}
