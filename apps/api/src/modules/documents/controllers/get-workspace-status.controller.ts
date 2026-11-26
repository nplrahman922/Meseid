import type { Tx } from "../../../db/client";
import { errorResponse, successResponse } from "../../../logs";
import { getWorkspaceStatusAction } from "../actions/get-workspace-status.action";

/**
 * Controller untuk GET /api/owner/dokumen/workspace/status
 */
export async function getWorkspaceStatusController({
  owner,
  query,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  query?: { fiscalYear?: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const parsedYear = query?.fiscalYear ? Number(query.fiscalYear) : undefined;
    if (parsedYear !== undefined && (!Number.isInteger(parsedYear) || parsedYear < 2000 || parsedYear > 2100)) {
      return errorResponse(set, "INVALID_QUERY", "fiscalYear tidak valid", 400);
    }

    const data = await runOwnerTx((tx) =>
      getWorkspaceStatusAction(tx, owner.id, parsedYear)
    );
    return successResponse({ data }, "Status workspace dokumen berhasil diambil");
  } catch (err: any) {
    return errorResponse(set, "WORKSPACE_STATUS_FAILED", err?.message || "Gagal membaca status workspace", 500);
  }
}
