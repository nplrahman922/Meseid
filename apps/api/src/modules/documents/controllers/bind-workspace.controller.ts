import type { Tx } from "../../../db/client";
import { errorResponse, successResponse } from "../../../logs";
import { bindWorkspaceAction } from "../actions/bind-workspace.action";
import {
  DocumentProRequiredError,
  requireProDocumentAccess,
} from "../actions/require-pro-document-access.helper";
import type { BindWorkspaceInput } from "../dokumen.types";

/**
 * Controller untuk PUT /api/owner/dokumen/workspace/bind
 */
export async function bindWorkspaceController({
  owner,
  body,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  body: BindWorkspaceInput;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx(async (tx) => {
      await requireProDocumentAccess(tx, owner.id);
      return bindWorkspaceAction(tx, owner.id, body);
    });
    return successResponse({ data }, "Binding Google Sheets & Drive berhasil diperbarui");
  } catch (err: any) {
    if (err instanceof DocumentProRequiredError) {
      return errorResponse(set, err.code, err.message, err.statusCode);
    }
    const msg = err?.message || "Gagal mengikat file Google Drive";
    const needsScope = msg.includes("drive.file") || msg.includes("DRIVE_SCOPE") || msg.includes("GOOGLE_NOT_CONNECTED");
    return errorResponse(
      set,
      needsScope ? "DRIVE_SCOPE_REQUIRED" : "WORKSPACE_BIND_FAILED",
      msg,
      needsScope ? 403 : 400
    );
  }
}
