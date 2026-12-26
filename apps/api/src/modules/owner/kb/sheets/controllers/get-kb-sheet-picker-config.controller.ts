import type { Tx } from "../../../../../db/client";
import { successResponse } from "../../../../../logs";
import { getKbSheetPickerConfigAction } from "../actions/get-kb-sheet-picker-config.action";

/**
 * Controller untuk GET /api/owner/kb/sheets/picker-config
 */
export async function getKbSheetPickerConfigController({
  owner,
  runOwnerTx,
}: {
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
}) {
  const config = await runOwnerTx((tx) => getKbSheetPickerConfigAction(tx, owner.id));
  return successResponse(config, "Konfigurasi Google Picker berhasil dimuat.");
}
