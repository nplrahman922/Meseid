import type { Tx } from "../../../db/client";
import { successResponse } from "../../../logs";
import { searchJournalsAction } from "../actions/search-journals.action";
import { handleFinanceControllerError } from "../helpers/finance-error.helper";

export async function searchJournalsController({
  owner,
  query,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  query?: { q?: string; from?: string; to?: string; kind?: "normal" | "reversal"; accountCode?: string; limit?: string; offset?: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx((tx) =>
      searchJournalsAction(tx, owner.id, {
        q: query?.q,
        from: query?.from,
        to: query?.to,
        kind: query?.kind,
        accountCode: query?.accountCode,
        limit: query?.limit ? Number(query.limit) : undefined,
        offset: query?.offset ? Number(query.offset) : undefined,
      })
    );
    return successResponse({ data }, "Daftar jurnal berhasil diambil");
  } catch (err: any) {
    return handleFinanceControllerError(set, err, "SEARCH_JOURNALS_FAILED");
  }
}
