import { errorResponse } from "../../../logs";

/**
 * Memetakan error deterministik modul keuangan menjadi status HTTP yang tepat.
 */
export function handleFinanceControllerError(
  set: { status?: number | string },
  err: any,
  defaultCode: string
) {
  const msg: string = err?.message || "Terjadi kesalahan pada operasi keuangan";
  const lower = msg.toLowerCase();

  if (lower.includes("tidak ditemukan")) {
    return errorResponse(set, "NOT_FOUND", msg, 404);
  }
  if (
    lower.includes("cicilan") ||
    lower.includes("settled_amount") ||
    lower.includes("settled subledger") ||
    lower.includes("sudah dibalik") ||
    lower.includes("has already been reversed") ||
    lower.includes("cannot reverse an existing reversal") ||
    lower.includes("berstatus")
  ) {
    return errorResponse(set, "CONFLICT", msg, 409);
  }
  if (lower.includes("access denied")) {
    return errorResponse(set, "FORBIDDEN", msg, 403);
  }
  return errorResponse(set, defaultCode, msg, 400);
}
