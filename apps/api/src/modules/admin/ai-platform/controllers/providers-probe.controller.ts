import type { Tx } from "../../../../db/client";
import { errorResponse, successResponse, type SetContext } from "../../../../logs";
import { isValidUuid } from "../../actions/get-admin-owner-detail.action";
import {
  discoverProviderModelsAction,
  testAiProviderAction,
} from "../actions/test-and-discover-provider.action";

interface ProbeCtx {
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: SetContext;
  params?: { id?: string };
}

export async function testAiProviderController({ runAdminTx, set, params }: ProbeCtx) {
  try {
    const id = params?.id || "";
    if (!isValidUuid(id)) {
      return errorResponse(set, "INVALID_PROVIDER_ID", "ID provider tidak valid", 400);
    }
    const result = await runAdminTx((tx) => testAiProviderAction(tx, id));
    return successResponse({ result }, "Uji koneksi provider AI selesai");
  } catch (err: any) {
    return errorResponse(set, "TEST_AI_PROVIDER_FAILED", err?.message || "Gagal menguji koneksi provider AI", 400);
  }
}

export async function discoverProviderModelsController({ runAdminTx, set, params }: ProbeCtx) {
  try {
    const id = params?.id || "";
    if (!isValidUuid(id)) {
      return errorResponse(set, "INVALID_PROVIDER_ID", "ID provider tidak valid", 400);
    }
    const data = await runAdminTx((tx) => discoverProviderModelsAction(tx, id));
    return successResponse(data, "Daftar model provider berhasil ditarik");
  } catch (err: any) {
    return errorResponse(set, "DISCOVER_MODELS_FAILED", err?.message || "Gagal menarik daftar model dari provider", 400);
  }
}
