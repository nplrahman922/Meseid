import type { Tx } from "../../../../db/client";
import { errorResponse, successResponse, type SetContext } from "../../../../logs";
import { getProviderCreditsSummaryAction } from "../actions/get-provider-credits-summary.action";

export async function getAdminProviderCreditsController({
  runAdminTx,
  set,
}: {
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: SetContext;
}) {
  try {
    const data = await runAdminTx((tx) => getProviderCreditsSummaryAction(tx));
    return successResponse(data, "Saldo kredit live provider AI berhasil dimuat.");
  } catch (err: any) {
    return errorResponse(
      set,
      "PROVIDER_CREDITS_FAILED",
      err?.message || "Gagal memeriksa saldo kredit live provider AI.",
      500
    );
  }
}
