import { withSystemContext } from "../../../db/client";
import { errorResponse, successResponse } from "../../../logs";
import { createMidtransCheckoutAction } from "../actions/create-midtrans-checkout.action";
import { BillingError, type CheckoutInput } from "../billing.types";

export async function createMidtransCheckoutController({
  owner,
  user,
  body,
  set,
}: {
  owner: { id: string; userId: string; businessName: string };
  user: { email: string };
  body: CheckoutInput;
  set: { status?: number | string };
}) {
  try {
    const data = await withSystemContext((tx) =>
      createMidtransCheckoutAction(
        tx,
        { id: owner.id, userId: owner.userId, email: user.email, businessName: owner.businessName },
        body
      )
    );
    return successResponse({ data }, "Checkout Midtrans berhasil dibuat");
  } catch (err: any) {
    if (err instanceof BillingError) {
      return errorResponse(set, err.code, err.message, err.statusCode);
    }
    return errorResponse(set, "CHECKOUT_FAILED", err?.message || "Gagal membuat checkout pembayaran", 400);
  }
}
