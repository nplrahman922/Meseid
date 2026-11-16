import type { Tx } from "../../../../db/client";
import { successResponse } from "../../../../logs";
import { resetModerationStrikeAction } from "../actions/reset-moderation-strike.action";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Controller untuk DELETE /api/owner/kanal/moderation/strikes/:id
 */
export async function resetModerationStrikeController({
  owner,
  params,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  params: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: any;
}) {
  const id = params?.id || "";
  if (!UUID_REGEX.test(id)) {
    set.status = 400;
    return { error: "INVALID_ID", message: "Format ID catatan strike tidak valid." };
  }

  const deleted = await runOwnerTx(async (tx) => {
    return await resetModerationStrikeAction(tx, owner.id, id);
  });

  if (!deleted) {
    set.status = 404;
    return { error: "NOT_FOUND", message: "Catatan strike pelanggar tidak ditemukan." };
  }

  return successResponse(
    { reset: deleted },
    `Catatan strike aktif untuk pengirim '${deleted.sender_id}' berhasil direset.`
  );
}
