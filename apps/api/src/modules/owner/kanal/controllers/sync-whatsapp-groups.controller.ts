import type { Tx } from "../../../../db/client";
import { successResponse } from "../../../../logs";
import { syncOwnerWhatsAppGroupsAction } from "../actions/sync-whatsapp-groups.action";

/**
 * Controller untuk POST /api/owner/kanal/sync-whatsapp-groups
 * Menyinkronkan daftar grup WhatsApp aktif dari Bot Gateway ke channel_access_rules owner.
 */
export async function syncOwnerWhatsAppGroupsController({
  owner,
  runOwnerTx,
}: {
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
}) {
  const result = await runOwnerTx(async (tx) => {
    return await syncOwnerWhatsAppGroupsAction(tx, owner.id);
  });

  const message = result.connected
    ? result.synced_count > 0
      ? `Berhasil menyinkronkan ${result.synced_count} grup WhatsApp (${result.inserted_count} grup baru siap diaktifkan).`
      : "Sinkronisasi selesai. Belum ada grup WhatsApp yang diikuti oleh nomor bot ini."
    : "WhatsApp belum terhubung. Hubungkan WhatsApp terlebih dahulu untuk menyinkronkan grup.";

  return successResponse(result, message);
}
