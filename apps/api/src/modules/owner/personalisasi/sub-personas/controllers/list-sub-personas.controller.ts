import type { Tx } from "../../../../../db/client";
import { successResponse } from "../../../../../logs";
import { listSubPersonasAction } from "../actions/list-sub-personas.action";
import type { ParentPersona } from "../sub-persona.types";

export async function listSubPersonasController({
  query,
  owner,
  runOwnerTx,
}: {
  query?: { parent_persona?: ParentPersona };
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
}) {
  const parentPersona =
    query?.parent_persona === "assistant" || query?.parent_persona === "admin"
      ? query.parent_persona
      : undefined;
  const items = await runOwnerTx((tx) =>
    listSubPersonasAction(tx, owner.id, { parentPersona })
  );
  return successResponse({ items }, "Daftar sub-persona berhasil dimuat.");
}
