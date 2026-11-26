import type { Tx } from "../../../../db/client";
import { errorResponse, successResponse, type SetContext } from "../../../../logs";
import { isValidUuid } from "../../actions/get-admin-owner-detail.action";
import { testAdminPresetAction } from "../actions/manage-admin-preset.action";

export async function testAdminPresetController({
  runAdminTx,
  set,
  params,
  body,
}: {
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: SetContext;
  params?: { id?: string };
  body?: { prompt?: string };
}) {
  try {
    const id = params?.id || "";
    if (!isValidUuid(id)) {
      return errorResponse(set, "INVALID_PRESET_ID", "ID preset tidak valid", 400);
    }
    const result = await runAdminTx((tx) => testAdminPresetAction(tx, id, body?.prompt));
    return successResponse({ result }, "Uji prompt sandbox preset AI berhasil");
  } catch (err: any) {
    return errorResponse(set, "TEST_AI_PRESET_FAILED", err?.message || "Uji prompt preset AI gagal", 400);
  }
}
