import type { Tx } from "../../../db/client";

/**
 * Menghapus 1 thread Copilot milik owner (cascade pesan & proposal).
 */
export async function deleteCopilotThreadAction(
  tx: Tx,
  ownerId: string,
  threadId: string
): Promise<boolean> {
  const res = await tx`
    DELETE FROM copilot_threads
    WHERE id = ${threadId}::uuid AND owner_id = ${ownerId}::uuid;
  `;
  return res.count > 0;
}
