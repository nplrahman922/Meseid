import type { Tx } from "../../../../db/client";
import { errorResponse, successResponse, type SetContext } from "../../../../logs";
import {
  createAdminAlertAction,
  listAdminAlertsAction,
  updateAdminAlertStatusAction,
} from "../actions/list-and-manage-alerts.action";
import type { AdminAlertSeverity, AdminAlertStatus } from "../ops.types";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listAdminAlertsController({
  runAdminTx,
  query,
  set,
}: {
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  query?: { status?: string; severity?: string; limit?: string };
  set: SetContext;
}) {
  try {
    const data = await runAdminTx((tx) => listAdminAlertsAction(tx, query));
    return successResponse(data, "Daftar alert operasional berhasil dimuat.");
  } catch (err: any) {
    return errorResponse(set, "LIST_ALERTS_FAILED", err?.message || "Gagal memuat daftar alert.", 500);
  }
}

export async function createAdminAlertController({
  runAdminTx,
  session,
  body,
  set,
}: {
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  session?: { userId?: string } | null;
  body: { severity: AdminAlertSeverity; title: string; description: string };
  set: SetContext;
}) {
  try {
    const alert = await runAdminTx((tx) =>
      createAdminAlertAction(tx, body, session?.userId)
    );
    set.status = 201;
    return successResponse({ alert }, "Alert insiden berhasil dicatat.");
  } catch (err: any) {
    return errorResponse(set, "CREATE_ALERT_FAILED", err?.message || "Gagal mencatat alert.", 400);
  }
}

export async function updateAdminAlertStatusController({
  runAdminTx,
  session,
  params,
  body,
  set,
}: {
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  session?: { userId?: string } | null;
  params: { id: string };
  body: { status: AdminAlertStatus; reason?: string };
  set: SetContext;
}) {
  try {
    const id = params?.id || "";
    if (!UUID_REGEX.test(id)) {
      return errorResponse(set, "INVALID_ALERT_ID", "Format ID alert tidak valid.", 400);
    }

    const alert = await runAdminTx((tx) =>
      updateAdminAlertStatusAction(tx, id, body.status, body.reason, session?.userId)
    );
    return successResponse(
      { alert },
      `Status alert berhasil diubah menjadi '${alert.status}'.`
    );
  } catch (err: any) {
    const isNotFound = String(err?.message || "").includes("tidak ditemukan");
    return errorResponse(
      set,
      isNotFound ? "ALERT_NOT_FOUND" : "UPDATE_ALERT_FAILED",
      err?.message || "Gagal memperbarui status alert.",
      isNotFound ? 404 : 400
    );
  }
}
