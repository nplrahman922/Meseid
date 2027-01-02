import type { Tx } from "../../../../../db/client";
import { successResponse } from "../../../../../logs";
import { getPersonaFactorTreeAction } from "../actions/get-persona-factor-tree.action";

export async function getPersonaFactorTreeController({
  owner,
  runOwnerTx,
}: {
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
}) {
  const tree = await runOwnerTx((tx) => getPersonaFactorTreeAction(tx, owner.id));
  return successResponse({ tree }, "Pohon faktor persona berhasil dimuat.");
}
