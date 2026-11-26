import type { Tx } from "../../../db/client";
import { errorResponse, successResponse } from "../../../logs";
import { withDocumentLock } from "../general/doc-lock.helper";
import type { GeneralDocOutputFormat } from "../general/doc-version-persister.helper";
import { patchDocumentFieldsAction } from "../actions/patch-document-fields.action";
import {
  DocumentProRequiredError,
  requireProDocumentAccess,
} from "../actions/require-pro-document-access.helper";

export async function patchDocumentFieldsController({
  owner,
  params,
  body,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  params: { id: string };
  body: {
    fields: Record<string, any>;
    title?: string;
    outputFormat?: GeneralDocOutputFormat;
    changeNote?: string;
  };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await withDocumentLock(params.id, () =>
      runOwnerTx(async (tx) => {
        await requireProDocumentAccess(tx, owner.id);
        return patchDocumentFieldsAction(tx, owner.id, {
          documentId: params.id,
          fields: body.fields,
          title: body.title,
          outputFormat: body.outputFormat,
          changeNote: body.changeNote,
        });
      })
    );
    return successResponse({ data }, `Dokumen diperbarui ke versi v${data.versionNo}`);
  } catch (err: any) {
    if (err instanceof DocumentProRequiredError) {
      return errorResponse(set, err.code, err.message, err.statusCode);
    }
    const status = /tidak ditemukan/i.test(err?.message || "") ? 404 : 400;
    return errorResponse(set, "PATCH_DOCUMENT_FAILED", err?.message || "Gagal memperbarui field dokumen", status);
  }
}
