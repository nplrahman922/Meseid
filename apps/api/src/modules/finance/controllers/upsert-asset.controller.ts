import type { Tx } from "../../../db/client";
import { successResponse } from "../../../logs";
import { createAssetAction } from "../actions/create-asset.action";
import { updateAssetAttributesAction } from "../actions/update-asset-attributes.action";
import { handleFinanceControllerError } from "../helpers/finance-error.helper";
import type { UpsertAssetInput } from "../keuangan.types";

export async function upsertAssetController({
  owner,
  body,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  body: UpsertAssetInput;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runOwnerTx(async (tx) => {
      if (body.assetId?.trim()) {
        return await updateAssetAttributesAction(tx, owner.id, body.assetId.trim(), body);
      }
      return await createAssetAction(tx, owner.id, body);
    });
    return successResponse({ data }, "Data aset tetap berhasil disimpan");
  } catch (err: any) {
    return handleFinanceControllerError(set, err, "UPSERT_ASSET_FAILED");
  }
}
