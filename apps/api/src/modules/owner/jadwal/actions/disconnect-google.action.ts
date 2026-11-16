import { Tx } from "../../../../db/client";
import { GoogleCalendarClient } from "../../../../adapters/google-calendar";

/**
 * Memutuskan koneksi Google Calendar milik owner dan menghapus token terenkripsi.
 */
export async function disconnectGoogleAction(
  tx: Tx,
  ownerId: string
): Promise<{ disconnected: boolean }> {
  await GoogleCalendarClient.revokeConnection(tx, ownerId);
  return { disconnected: true };
}
