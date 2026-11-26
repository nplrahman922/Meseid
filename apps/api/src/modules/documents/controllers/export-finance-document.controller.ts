import type { Tx } from "../../../db/client";
import { errorResponse, successResponse } from "../../../logs";
import { exportFinanceDocumentAction } from "../actions/export-finance-document.action";
import {
  DocumentProRequiredError,
  requireProDocumentAccess,
} from "../actions/require-pro-document-access.helper";
import type { ExportFinanceDocumentInput } from "../dokumen.types";

export async function exportFinanceDocumentController({
  owner,
  body,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  body: ExportFinanceDocumentInput;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx(async (tx) => {
      await requireProDocumentAccess(tx, owner.id);
      return exportFinanceDocumentAction(tx, owner.id, body);
    });
    return successResponse({ data }, "Laporan keuangan berhasil diekspor dan diarsipkan");
  } catch (err: any) {
    if (err instanceof DocumentProRequiredError) {
      return errorResponse(set, err.code, err.message, err.statusCode);
    }
    return errorResponse(set, "EXPORT_DOCUMENT_FAILED", err?.message || "Gagal mengekspor laporan keuangan", 400);
  }
}
