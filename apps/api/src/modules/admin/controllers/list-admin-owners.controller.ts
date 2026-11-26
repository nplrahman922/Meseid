import { handleAdminOperationError, successResponse } from "../../../logs";
import type { AdminContext } from "../admin.controller";
import {
  listAdminOwnersAction,
  normalizeListOwnersQuery,
} from "../actions/list-admin-owners.action";

/**
 * Controller untuk GET /api/admin/owners
 */
export async function listAdminOwnersController({ runAdminTx, set, query }: AdminContext) {
  try {
    const normalized = normalizeListOwnersQuery(query || {});
    const result = await runAdminTx(async (tx) => {
      return await listAdminOwnersAction(tx, normalized);
    });

    return successResponse(result, "Daftar owner berhasil dimuat");
  } catch (err: any) {
    return handleAdminOperationError(set, "list_admin_owners", err);
  }
}
