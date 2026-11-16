import { Tx } from "../../../../db/client";
import { successResponse, errorResponse } from "../../../../logs";
import { respondBookingAction } from "../actions/respond-booking.action";
import {
  dispatchCustomerBookingDecisionNotification,
  prepareCustomerBookingDecisionContext,
} from "../actions/notify-customer-booking-decision.action";

/**
 * Controller untuk POST /api/owner/jadwal/bookings/:id/respond
 */
export async function respondBookingController({
  owner,
  params,
  body,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  params: { id: string };
  body: { action: "approve" | "reject"; notes?: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const { data, notifyCtx } = await runOwnerTx(async (tx) => {
      const booking = await respondBookingAction(tx, owner.id, {
        bookingId: params.id,
        action: body.action,
        notes: body.notes,
      });
      const ctx = await prepareCustomerBookingDecisionContext(
        tx,
        owner.id,
        booking,
        body.action,
        body.notes
      );
      return { data: booking, notifyCtx: ctx };
    });

    const notifyResult = await dispatchCustomerBookingDecisionNotification(notifyCtx);
    const actionText = body.action === "approve" ? "disetujui" : "ditolak";
    return successResponse(
      { data, customerNotified: notifyResult.sent },
      `Permintaan booking berhasil ${actionText}`
    );
  } catch (err: any) {
    const isConflict = err.message?.includes("bertabrakan") || err.message?.includes("exclude");
    return errorResponse(
      set,
      isConflict ? "CONFLICT" : "RESPOND_FAILED",
      err.message,
      isConflict ? 409 : 400
    );
  }
}
