import type { Tx } from "../../../../db/client";
import { errorResponse, successResponse, type SetContext } from "../../../../logs";
import { suspendOwnerAction } from "../actions/suspend-owner.action";
import { publishOwnerRealtimeEvent } from "../../../realtime";

export async function suspendOwnerController({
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
    const result = await suspendOwnerAction(params.ownerId, body?.reason || "", runAdminTx);
    publishOwnerRealtimeEvent(params.ownerId, ["auth"], "admin_suspend_owner", { immediate: true });
    return successResponse(
      { result },
      `Akun '${result.businessName}' berhasil ditangguhkan dan koneksi bot telah diputus.`
    );
  } catch (err: any) {
    const msg = err?.message || "Gagal menangguhkan akun tenant.";
    const status = msg.includes("tidak ditemukan") ? 404 : 400;
    return errorResponse(set, "SUSPEND_OWNER_FAILED", msg, status);
  }
}
