import type { Tx } from "../../../../db/client";
import { errorResponse, successResponse, type SetContext } from "../../../../logs";
import { unsuspendOwnerAction } from "../actions/unsuspend-owner.action";
import { publishOwnerRealtimeEvent } from "../../../realtime";

export async function unsuspendOwnerController({
  runAdminTx,
  params,
  body,
  set,
}: {
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  params: { ownerId: string };
  body: { reason: string };
  set: SetContext;
}) {
  try {
    const result = await runAdminTx((tx) =>
      unsuspendOwnerAction(tx, params.ownerId, body?.reason || "")
    );
    publishOwnerRealtimeEvent(params.ownerId, ["auth"], "admin_unsuspend_owner", { immediate: true });
    return successResponse(
      { result },
      `Akun '${result.businessName}' berhasil diaktifkan kembali.`
    );
  } catch (err: any) {
    const msg = err?.message || "Gagal mengaktifkan kembali akun tenant.";
    const status = msg.includes("tidak ditemukan") ? 404 : 400;
    return errorResponse(set, "UNSUSPEND_OWNER_FAILED", msg, status);
  }
}
