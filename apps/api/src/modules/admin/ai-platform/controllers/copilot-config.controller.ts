import type { Tx } from "../../../../db/client";
import { errorResponse, successResponse, type SetContext } from "../../../../logs";
import { getCopilotPlatformConfigAction } from "../actions/get-copilot-platform-config.action";
import { updateCopilotPlatformConfigAction } from "../actions/update-copilot-platform-config.action";
import { testCopilotToolCallingAction } from "../actions/test-copilot-tool-calling.action";
import type { UpdateCopilotPlatformConfigInput } from "../copilot-config.types";

interface CopilotAdminControllerCtx {
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: SetContext;
  session?: { userId?: string } | null;
  user?: { id?: string };
  body?: any;
}

export async function getCopilotConfigController({
  runAdminTx,
  set,
}: CopilotAdminControllerCtx) {
  try {
    const config = await runAdminTx((tx) => getCopilotPlatformConfigAction(tx));
    return successResponse({ config }, "Konfigurasi Copilot AI berhasil dimuat");
  } catch (err: any) {
    return errorResponse(
      set,
      "GET_COPILOT_CONFIG_FAILED",
      err?.message || "Gagal memuat konfigurasi Copilot AI",
      500
    );
  }
}

export async function updateCopilotConfigController({
  runAdminTx,
  set,
  session,
  user,
  body,
}: CopilotAdminControllerCtx) {
  try {
    const adminId = session?.userId || user?.id;
    const config = await runAdminTx((tx) =>
      updateCopilotPlatformConfigAction(tx, body as UpdateCopilotPlatformConfigInput, adminId)
    );
    return successResponse({ config }, "Konfigurasi Copilot AI berhasil disimpan");
  } catch (err: any) {
    return errorResponse(
      set,
      "UPDATE_COPILOT_CONFIG_FAILED",
      err?.message || "Gagal menyimpan konfigurasi Copilot AI",
      400
    );
  }
}

export async function testCopilotToolCallingController({
  runAdminTx,
  set,
  body,
}: CopilotAdminControllerCtx) {
  try {
    const result = await runAdminTx((tx) =>
      testCopilotToolCallingAction(tx, {
        primaryProviderId: body?.primaryProviderId,
        primaryModelId: body?.primaryModelId,
      })
    );
    return successResponse({ result }, "Uji sandbox Tool Calling selesai dijalankan");
  } catch (err: any) {
    return errorResponse(
      set,
      "TEST_COPILOT_SANDBOX_FAILED",
      err?.message || "Gagal menguji Tool Calling Copilot",
      400
    );
  }
}
