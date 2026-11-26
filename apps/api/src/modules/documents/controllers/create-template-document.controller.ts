import type { Tx } from "../../../db/client";
import { errorResponse, successResponse } from "../../../logs";
import {
  createTemplateDocumentAction,
  type CreateTemplateDocumentInput,
} from "../actions/create-template-document.action";
import {
  DocumentProRequiredError,
  requireProDocumentAccess,
} from "../actions/require-pro-document-access.helper";

export async function createTemplateDocumentController({
  owner,
  body,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  body: CreateTemplateDocumentInput;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx(async (tx) => {
      await requireProDocumentAccess(tx, owner.id);
      return createTemplateDocumentAction(tx, owner.id, body);
    });
    return successResponse({ data }, `Dokumen ${data.templateKey} berhasil dibuat (v1)`);
  } catch (err: any) {
    if (err instanceof DocumentProRequiredError) {
      return errorResponse(set, err.code, err.message, err.statusCode);
    }
    return errorResponse(set, "CREATE_TEMPLATE_DOCUMENT_FAILED", err?.message || "Gagal membuat dokumen template", 400);
  }
}
