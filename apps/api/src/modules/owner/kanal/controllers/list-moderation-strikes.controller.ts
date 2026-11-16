import type { Tx } from "../../../../db/client";
import { successResponse } from "../../../../logs";
import { listModerationStrikesAction } from "../actions/list-moderation-strikes.action";
import type { ListModerationStrikesFilter } from "../moderation-tracking.types";

/**
 * Controller untuk GET /api/owner/kanal/moderation/strikes
 */
export async function listModerationStrikesController({
  owner,
  query,
  runOwnerTx,
}: {
  owner: { id: string };
  query: ListModerationStrikesFilter;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
}) {
  const data = await runOwnerTx(async (tx) => {
    return await listModerationStrikesAction(tx, owner.id, query);
  });

  return successResponse(
    { data },
    "Daftar catatan pelanggaran (strike warning) berhasil diambil."
  );
}
