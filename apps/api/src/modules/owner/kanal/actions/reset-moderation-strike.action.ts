import type { Tx } from "../../../../db/client";

/**
 * Menghapus / mereset catatan strike aktif milik pengirim tertentu untuk owner yang bersangkutan,
 * tanpa menghapus riwayat historis di `moderation_violation_logs`.
 */
export async function resetModerationStrikeAction(
  tx: Tx,
  ownerId: string,
  strikeId: string
): Promise<{ id: string; sender_id: string } | null> {
  const [deleted] = await tx<{ id: string; sender_id: string }[]>`
    DELETE FROM moderation_sender_strikes
    WHERE id = ${strikeId}::uuid
      AND owner_id = ${ownerId}::uuid
    RETURNING id, sender_id;
  `;

  return deleted || null;
}
