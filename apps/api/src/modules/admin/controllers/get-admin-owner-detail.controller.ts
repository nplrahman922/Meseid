import { errorResponse, handleAdminOperationError, successResponse } from "../../../logs";
import type { AdminContext } from "../admin.controller";
import {
  getAdminOwnerDetailAction,
  isValidUuid,
} from "../actions/get-admin-owner-detail.action";

/**
 * Controller untuk GET /api/admin/owners/:ownerId
 */
export async function getAdminOwnerDetailController({
  runAdminTx,
  set,
  params,
}: AdminContext & { params?: { ownerId?: string } }) {
  try {
    const ownerId = (params?.ownerId || "").trim();
    if (!isValidUuid(ownerId)) {
      return errorResponse(set, "INVALID_OWNER_ID", "Format ownerId tidak valid (harus UUID).", 400);
    }

    const detail = await runAdminTx(async (tx) => {
      return await getAdminOwnerDetailAction(tx, ownerId);
    });

    if (!detail) {
      return errorResponse(set, "OWNER_NOT_FOUND", "Data tenant owner tidak ditemukan.", 404);
    }

    return successResponse(detail, "Detail metadata owner berhasil dimuat");
  } catch (err: any) {
    return handleAdminOperationError(set, "get_admin_owner_detail", err);
  }
}
