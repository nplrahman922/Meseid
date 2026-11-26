import type { Tx } from "../../../db/client";
import { toUserFriendlyWorkspaceError } from "../../../adapters/google-workspace/workspace-auth.helper";
import { createModuleLogger, errorResponse, successResponse } from "../../../logs";
import { resyncWorkspaceAction } from "../actions/resync-workspace.action";
import {
  DocumentProRequiredError,
  requireProDocumentAccess,
} from "../actions/require-pro-document-access.helper";
import type { ResyncWorkspaceInput } from "../dokumen.types";

const resyncLogger = createModuleLogger("resync-workspace-controller");

/**
 * Controller untuk POST /api/owner/dokumen/workspace/resync
 */
export async function resyncWorkspaceController({
  owner,
  body,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  body?: ResyncWorkspaceInput;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const normalizedInput: ResyncWorkspaceInput = {
      fiscalYear: body?.fiscalYear,
      scope: body?.scope ?? body?.mode ?? "verify",
      tabTitle: body?.tabTitle ?? body?.tabName,
    };
    const data = await runOwnerTx(async (tx) => {
      await requireProDocumentAccess(tx, owner.id);
      return resyncWorkspaceAction(tx, owner.id, normalizedInput);
    });
    return successResponse({ data }, "Sinkronisasi Google Drive selesai");
  } catch (err: any) {
    if (err instanceof DocumentProRequiredError) {
      return errorResponse(set, err.code, err.message, err.statusCode);
    }
    const rawMsg = err?.message || "";
    resyncLogger.error("Resync workspace Drive gagal", { ownerId: owner.id, error: rawMsg });
    const needsScope =
      rawMsg.includes("drive.file") ||
      rawMsg.includes("DRIVE_SCOPE") ||
      rawMsg.includes("GOOGLE_NOT_CONNECTED");
    const safeMsg = toUserFriendlyWorkspaceError(
      rawMsg,
      "Sinkronisasi Google Drive belum dapat diselesaikan. Pastikan folder dan file tidak terhapus lalu coba lagi."
    );
    return errorResponse(
      set,
      needsScope ? "DRIVE_SCOPE_REQUIRED" : "WORKSPACE_RESYNC_FAILED",
      safeMsg,
      needsScope ? 403 : 400
    );
  }
}
