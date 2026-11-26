import type { Tx } from "../../../db/client";
import { errorResponse, successResponse } from "../../../logs";
import { listCreditLedgerAction } from "../actions/list-credit-ledger.action";

export async function listCreditLedgerController({
  owner,
  query,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  query: { limit?: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const limit = query?.limit ? Number(query.limit) : 50;
    const data = await runOwnerTx((tx) => listCreditLedgerAction(tx, owner.id, limit));
    return successResponse({ data }, "Mutasi kredit AI USD berhasil diambil");
  } catch (err: any) {
    return errorResponse(set, "CREDIT_LEDGER_FAILED", err?.message || "Gagal memuat mutasi kredit", 500);
  }
}
