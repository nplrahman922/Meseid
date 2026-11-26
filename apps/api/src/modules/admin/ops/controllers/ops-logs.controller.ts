import type { Tx } from "../../../../db/client";
import { errorResponse, successResponse, type SetContext } from "../../../../logs";
import {
  listAdminSystemLogsAction,
  purgeOldLogsAction,
  type AdminSystemLogsQuery,
} from "../actions/list-and-purge-logs.action";
import { getLiveComponentsHealthAction } from "../actions/get-live-components-health.action";

export async function listAdminSystemLogsController({
  runAdminTx,
  query,
  set,
}: {
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  query?: AdminSystemLogsQuery;
  set: SetContext;
}) {
  try {
    const data = await runAdminTx(async (tx) => {
      const logsPayload = await listAdminSystemLogsAction(tx, query);
      const liveComponents = await getLiveComponentsHealthAction(tx, logsPayload.health24h);
      return {
        ...logsPayload,
        liveComponents,
      };
    });
    return successResponse(data, "Log sistem & ringkasan kesehatan 24 jam berhasil dimuat.");
  } catch (err: any) {
    return errorResponse(
      set,
      "LIST_SYSTEM_LOGS_FAILED",
      err?.message || "Gagal memuat log sistem.",
      500
    );
  }
}

export async function purgeOldLogsController({
  runAdminTx,
  session,
  body,
  set,
}: {
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  session?: { userId?: string } | null;
  body?: { retentionDays?: number };
  set: SetContext;
}) {
  try {
    const result = await purgeOldLogsAction(
      body?.retentionDays,
      session?.userId,
      runAdminTx
    );
    return successResponse(
      result,
      `Pembersihan log lebih lama dari ${result.retentionDays} hari selesai (${result.purgedSystemLogs} baris system_logs dibersihkan).`
    );
  } catch (err: any) {
    return errorResponse(
      set,
      "PURGE_OLD_LOGS_FAILED",
      err?.message || "Gagal membersihkan log lama.",
      500
    );
  }
}
