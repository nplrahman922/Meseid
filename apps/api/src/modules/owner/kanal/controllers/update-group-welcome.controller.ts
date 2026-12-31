import { Tx } from "../../../../db/client";
import { successResponse, validationErrorResponse } from "../../../../logs";
import { publishOwnerRealtimeEvent } from "../../../realtime";
import { updateGroupWelcomeAction } from "../actions/update-group-welcome.action";
import { UpdateGroupWelcomeInput } from "../kanal-access.types";

/**
 * Controller untuk PUT /api/owner/kanal/groups/:id/welcome
 */
export async function updateGroupWelcomeController({
  owner,
  params,
  body,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  params: { id: string };
  body: UpdateGroupWelcomeInput;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: any;
}) {
  try {
    const rule = await runOwnerTx(async (tx) => {
      return await updateGroupWelcomeAction(tx, owner.id, params.id, body);
    });

    publishOwnerRealtimeEvent(owner.id, ["kanal"], "group_welcome_updated");

    return successResponse(
      { rule },
      rule.welcome_enabled
        ? `Sapaan member baru untuk grup "${rule.target_name}" berhasil diaktifkan.`
        : `Pengaturan sapaan grup "${rule.target_name}" berhasil disimpan.`
    );
  } catch (err: any) {
    return validationErrorResponse(
      set,
      err.message || "Gagal menyimpan pengaturan sapaan member baru grup."
    );
  }
}
