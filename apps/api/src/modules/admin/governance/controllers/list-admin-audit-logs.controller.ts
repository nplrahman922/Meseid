import type { Tx } from "../../../../db/client";
import { errorResponse, successResponse, type SetContext } from "../../../../logs";
import { listAdminAuditLogsAction } from "../actions/list-admin-audit-logs.action";
import type { AdminAuditLogsQuery } from "../governance.types";

export async function listAdminAuditLogsController({
  runAdminTx,
  query,
  set,
}: {
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  query?: AdminAuditLogsQuery;
  set: SetContext;
}) {
  try {
    const data = await runAdminTx((tx) => listAdminAuditLogsAction(tx, query));
    return successResponse(data, "Riwayat audit trail Admin berhasil dimuat.");
  } catch (err: any) {
    return errorResponse(
      set,
      "LIST_AUDIT_LOGS_FAILED",
      err?.message || "Gagal memuat riwayat audit trail Admin.",
      500
    );
  }
}
