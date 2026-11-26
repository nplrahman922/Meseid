import type { Tx } from "../../../../db/client";
import { errorResponse, successResponse, type SetContext } from "../../../../logs";
import {
  listAdminChannelsHealthAction,
  resetStaleChannelAction,
} from "../actions/channels-health.action";

export async function listAdminChannelsHealthController({
  runAdminTx,
  set,
}: {
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: SetContext;
}) {
  try {
    const data = await runAdminTx((tx) => listAdminChannelsHealthAction(tx));
    return successResponse(data, "Status kesehatan kanal tenant berhasil dimuat.");
  } catch (err: any) {
    return errorResponse(
      set,
      "LIST_CHANNELS_HEALTH_FAILED",
      err?.message || "Gagal memuat status kesehatan kanal.",
      500
    );
  }
}

export async function resetStaleChannelController({
  runAdminTx,
  session,
  params,
  body,
  set,
}: {
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  session?: { userId?: string } | null;
  params: { ownerId: string };
  body: { channelType: "whatsapp" | "telegram" | "google"; connectionId?: string };
  set: SetContext;
}) {
  try {
    const result = await resetStaleChannelAction(
      params.ownerId,
      body.channelType,
      body.connectionId,
      session?.userId,
      runAdminTx
    );
    return successResponse(
      result,
      `Status kanal ${result.channelType} milik '${result.businessName}' berhasil direset ke '${result.nextStatus}'.`
    );
  } catch (err: any) {
    const isNotFound = String(err?.message || "").includes("tidak ditemukan");
    return errorResponse(
      set,
      isNotFound ? "CHANNEL_NOT_FOUND" : "RESET_CHANNEL_FAILED",
      err?.message || "Gagal mereset status kanal.",
      isNotFound ? 404 : 400
    );
  }
}
