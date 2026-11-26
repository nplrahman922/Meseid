import type { Tx } from "../../../db/client";
import { errorResponse, successResponse } from "../../../logs";
import { withDocumentLock } from "../general/doc-lock.helper";
import type { GeneralDocOutputFormat } from "../general/doc-version-persister.helper";
import { revertDocumentVersionAction } from "../actions/revert-document-version.action";
import {
  DocumentProRequiredError,
  requireProDocumentAccess,
} from "../actions/require-pro-document-access.helper";

export async function revertDocumentVersionController({
  owner,
  params,
  body,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  params: { id: string };
  body: { targetVersionNo: number; outputFormat?: GeneralDocOutputFormat };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await withDocumentLock(params.id, () =>
      runOwnerTx(async (tx) => {
        await requireProDocumentAccess(tx, owner.id);
        return revertDocumentVersionAction(tx, owner.id, {
          documentId: params.id,
          targetVersionNo: Number(body.targetVersionNo),
          outputFormat: body.outputFormat,
        });
      })
    );
    return successResponse(
      { data },
      `Dokumen dikembalikan ke snapshot v${data.revertedFromVersion} sebagai versi baru v${data.versionNo}`
    );
  } catch (err: any) {
    if (err instanceof DocumentProRequiredError) {
      return errorResponse(set, err.code, err.message, err.statusCode);
    }
    const status = /tidak ditemukan/i.test(err?.message || "") ? 404 : 400;
    return errorResponse(set, "REVERT_DOCUMENT_FAILED", err?.message || "Gagal melakukan revert versi dokumen", status);
  }
}
