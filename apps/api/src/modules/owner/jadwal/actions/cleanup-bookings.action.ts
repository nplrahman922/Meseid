import { Tx } from "../../../../db/client";

export interface CleanupBookingsResult {
  deletedCount: number;
}

/**
 * Membersihkan antrean permohonan yang sudah selesai (disetujui/ditolak/dibatalkan)
 * atau yang tanggal slotnya sudah lewat, tanpa menyentuh tabel `schedules`.
 */
export async function cleanupBookingsAction(
  tx: Tx,
  ownerId: string
): Promise<CleanupBookingsResult> {
  const deletedRows = await tx<{ id: string }[]>`
    DELETE FROM bookings
    WHERE owner_id = ${ownerId}::uuid
      AND (
        status IN ('approved', 'rejected', 'cancelled')
        OR requested_end_at < now()
      )
    RETURNING id;
  `;

  return { deletedCount: deletedRows.length };
}
