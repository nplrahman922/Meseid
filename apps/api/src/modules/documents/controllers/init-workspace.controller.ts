import type { Tx } from "../../../db/client";
import { toUserFriendlyWorkspaceError } from "../../../adapters/google-workspace/workspace-auth.helper";
import { createModuleLogger, errorResponse, successResponse } from "../../../logs";
import { initWorkspaceAction } from "../actions/init-workspace.action";
import {
  DocumentProRequiredError,
  requireProDocumentAccess,
} from "../actions/require-pro-document-access.helper";
import type { InitWorkspaceInput } from "../dokumen.types";

const wsControllerLogger = createModuleLogger("init-workspace-controller");

/**
 * Controller untuk POST /api/owner/dokumen/workspace/init
 */
export async function initWorkspaceController({
  owner,
  body,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  body?: InitWorkspaceInput;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx(async (tx) => {
      await requireProDocumentAccess(tx, owner.id);
      return initWorkspaceAction(tx, owner.id, body ?? {});
    });
    return successResponse(
      { data },
      data.reusedExisting
        ? "Workspace pembukuan yang ada berhasil diverifikasi"
        : "Workspace pembukuan Google Drive berhasil diinisialisasi"
    );
  } catch (err: any) {
    if (err instanceof DocumentProRequiredError) {
      return errorResponse(set, err.code, err.message, err.statusCode);
    }
    const rawMsg = err?.message || "";
    wsControllerLogger.error("Inisialisasi workspace Drive gagal", { ownerId: owner.id, error: rawMsg });
    const needsScope =
      rawMsg.includes("drive.file") ||
      rawMsg.includes("DRIVE_SCOPE") ||
      rawMsg.includes("GOOGLE_NOT_CONNECTED");
    const safeMsg = toUserFriendlyWorkspaceError(
      rawMsg,
      "Terjadi kendala saat menyiapkan folder Google Drive Anda. Silakan coba beberapa saat lagi atau hubungkan ulang akun Google."
    );
    return errorResponse(
      set,
      needsScope ? "DRIVE_SCOPE_REQUIRED" : "WORKSPACE_INIT_FAILED",
      safeMsg,
      needsScope ? 403 : 400
    );
  }
}
