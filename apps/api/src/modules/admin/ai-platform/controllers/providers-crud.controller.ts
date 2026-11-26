import type { Tx } from "../../../../db/client";
import { errorResponse, successResponse, type SetContext } from "../../../../logs";
import { isValidUuid } from "../../actions/get-admin-owner-detail.action";
import { listAiProvidersAction } from "../actions/list-ai-providers.action";
import { upsertAiProviderAction } from "../actions/upsert-ai-provider.action";
import {
  deleteAiProviderAction,
  toggleAiProviderAction,
} from "../actions/toggle-delete-ai-provider.action";
import type { UpsertAiProviderInput } from "../ai-platform.types";

interface ProviderControllerCtx {
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: SetContext;
  session?: { userId?: string } | null;
  user?: { id?: string };
  params?: { id?: string };
  body?: any;
}

export async function listAiProvidersController({ runAdminTx, set }: ProviderControllerCtx) {
  try {
    const data = await runAdminTx((tx) => listAiProvidersAction(tx));
    return successResponse(data, "Daftar provider AI berhasil dimuat");
  } catch (err: any) {
    return errorResponse(set, "LIST_AI_PROVIDERS_FAILED", err?.message || "Gagal memuat provider AI", 500);
  }
}

export async function createAiProviderController({ runAdminTx, set, session, user, body }: ProviderControllerCtx) {
  try {
    const adminId = session?.userId || user?.id;
    const provider = await runAdminTx((tx) =>
      upsertAiProviderAction(tx, body as UpsertAiProviderInput, adminId)
    );
    return successResponse({ provider }, "Provider AI berhasil ditambahkan");
  } catch (err: any) {
    return errorResponse(set, "CREATE_AI_PROVIDER_FAILED", err?.message || "Gagal menambah provider AI", 400);
  }
}

export async function updateAiProviderController({
  runAdminTx,
  set,
  session,
  user,
  params,
  body,
}: ProviderControllerCtx) {
  try {
    const id = params?.id || "";
    if (!isValidUuid(id)) {
      return errorResponse(set, "INVALID_PROVIDER_ID", "ID provider tidak valid", 400);
    }
    const adminId = session?.userId || user?.id;
    const provider = await runAdminTx((tx) =>
      upsertAiProviderAction(tx, { ...(body as UpsertAiProviderInput), id }, adminId)
    );
    return successResponse({ provider }, "Provider AI berhasil diperbarui");
  } catch (err: any) {
    return errorResponse(set, "UPDATE_AI_PROVIDER_FAILED", err?.message || "Gagal memperbarui provider AI", 400);
  }
}

export async function toggleAiProviderController({
  runAdminTx,
  set,
  session,
  user,
  params,
  body,
}: ProviderControllerCtx) {
  try {
    const id = params?.id || "";
    if (!isValidUuid(id)) {
      return errorResponse(set, "INVALID_PROVIDER_ID", "ID provider tidak valid", 400);
    }
    const adminId = session?.userId || user?.id;
    const provider = await runAdminTx((tx) =>
      toggleAiProviderAction(tx, id, Boolean(body?.isActive), adminId)
    );
    return successResponse({ provider }, "Status provider AI berhasil diubah");
  } catch (err: any) {
    return errorResponse(set, "TOGGLE_AI_PROVIDER_FAILED", err?.message || "Gagal mengubah status provider AI", 400);
  }
}

export async function deleteAiProviderController({
  runAdminTx,
  set,
  session,
  user,
  params,
}: ProviderControllerCtx) {
  try {
    const id = params?.id || "";
    if (!isValidUuid(id)) {
      return errorResponse(set, "INVALID_PROVIDER_ID", "ID provider tidak valid", 400);
    }
    const adminId = session?.userId || user?.id;
    const deleted = await runAdminTx((tx) => deleteAiProviderAction(tx, id, adminId));
    return successResponse({ deleted }, "Provider AI berhasil dihapus");
  } catch (err: any) {
    return errorResponse(set, "DELETE_AI_PROVIDER_FAILED", err?.message || "Gagal menghapus provider AI", 400);
  }
}
