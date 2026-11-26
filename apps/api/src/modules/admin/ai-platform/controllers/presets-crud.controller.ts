import type { Tx } from "../../../../db/client";
import { errorResponse, successResponse, type SetContext } from "../../../../logs";
import { isValidUuid } from "../../actions/get-admin-owner-detail.action";
import { listAdminPresetsAction } from "../actions/list-admin-presets.action";
import { upsertAdminPresetAction } from "../actions/upsert-admin-preset.action";
import {
  deleteAdminPresetAction,
  toggleAdminPresetAction,
} from "../actions/manage-admin-preset.action";
import type { UpsertAdminPresetInput } from "../ai-platform.types";

interface PresetControllerCtx {
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: SetContext;
  session?: { userId?: string } | null;
  user?: { id?: string };
  params?: { id?: string };
  body?: any;
}

export async function listAdminPresetsController({ runAdminTx, set }: PresetControllerCtx) {
  try {
    const presets = await runAdminTx((tx) => listAdminPresetsAction(tx));
    return successResponse({ presets, total: presets.length }, "Katalog preset model AI berhasil dimuat");
  } catch (err: any) {
    return errorResponse(set, "LIST_AI_PRESETS_FAILED", err?.message || "Gagal memuat preset model AI", 500);
  }
}

export async function createAdminPresetController({ runAdminTx, set, session, user, body }: PresetControllerCtx) {
  try {
    const adminId = session?.userId || user?.id;
    const preset = await runAdminTx((tx) =>
      upsertAdminPresetAction(tx, body as UpsertAdminPresetInput, adminId)
    );
    return successResponse({ preset }, "Preset model AI berhasil ditambahkan");
  } catch (err: any) {
    return errorResponse(set, "CREATE_AI_PRESET_FAILED", err?.message || "Gagal menambah preset model AI", 400);
  }
}

export async function updateAdminPresetController({
  runAdminTx,
  set,
  session,
  user,
  params,
  body,
}: PresetControllerCtx) {
  try {
    const id = params?.id || "";
    if (!isValidUuid(id)) {
      return errorResponse(set, "INVALID_PRESET_ID", "ID preset tidak valid", 400);
    }
    const adminId = session?.userId || user?.id;
    const preset = await runAdminTx((tx) =>
      upsertAdminPresetAction(tx, { ...(body as UpsertAdminPresetInput), id }, adminId)
    );
    return successResponse({ preset }, "Preset model AI berhasil diperbarui");
  } catch (err: any) {
    return errorResponse(set, "UPDATE_AI_PRESET_FAILED", err?.message || "Gagal memperbarui preset model AI", 400);
  }
}

export async function toggleAdminPresetController({
  runAdminTx,
  set,
  session,
  user,
  params,
  body,
}: PresetControllerCtx) {
  try {
    const id = params?.id || "";
    if (!isValidUuid(id)) {
      return errorResponse(set, "INVALID_PRESET_ID", "ID preset tidak valid", 400);
    }
    const adminId = session?.userId || user?.id;
    const preset = await runAdminTx((tx) =>
      toggleAdminPresetAction(tx, id, Boolean(body?.isActive), adminId)
    );
    return successResponse({ preset }, "Status preset model AI berhasil diubah");
  } catch (err: any) {
    return errorResponse(set, "TOGGLE_AI_PRESET_FAILED", err?.message || "Gagal mengubah status preset AI", 400);
  }
}

export async function deleteAdminPresetController({
  runAdminTx,
  set,
  session,
  user,
  params,
}: PresetControllerCtx) {
  try {
    const id = params?.id || "";
    if (!isValidUuid(id)) {
      return errorResponse(set, "INVALID_PRESET_ID", "ID preset tidak valid", 400);
    }
    const adminId = session?.userId || user?.id;
    const deleted = await runAdminTx((tx) => deleteAdminPresetAction(tx, id, adminId));
    return successResponse({ deleted }, "Preset model AI berhasil dihapus");
  } catch (err: any) {
    return errorResponse(set, "DELETE_AI_PRESET_FAILED", err?.message || "Gagal menghapus preset AI", 400);
  }
}
