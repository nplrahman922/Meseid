import type { Tx } from "../../../../db/client";
import { successResponse } from "../../../../logs";
import { listModerationLogsAction } from "../actions/list-moderation-logs.action";
import type { ListModerationLogsFilter } from "../moderation-tracking.types";

/**
 * Controller untuk GET /api/owner/kanal/moderation/logs
 */
export async function listModerationLogsController({
  owner,
  query,
  runOwnerTx,
}: {
  owner: { id: string };
  query: ListModerationLogsFilter;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
}) {
  const logs = await runOwnerTx(async (tx) => {
    return await listModerationLogsAction(tx, owner.id, query);
  });

  return successResponse(
    { data: { logs, total: logs.length } },
    "Riwayat detail pelanggaran moderasi berhasil diambil."
  );
}
