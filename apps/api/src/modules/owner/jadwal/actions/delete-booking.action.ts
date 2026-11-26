import { Tx } from "../../../../db/client";

export interface DeleteBookingResult {
  deleted: boolean;
  id: string;
}

/**
 * Menghapus 1 item antrean permohonan booking (hanya yang sudah diproses atau tanggalnya sudah lewat)
 * tanpa menghapus jadwal terkonfirmasi yang sudah masuk ke tabel `schedules`.
 */
export async function deleteBookingAction(
  tx: Tx,
  ownerId: string,
  bookingId: string
): Promise<DeleteBookingResult> {
  const existing = await tx<{ id: string; status: string; requested_end_at: string }[]>`
    SELECT id, status, requested_end_at
    FROM bookings
    WHERE id = ${bookingId}::uuid AND owner_id = ${ownerId}::uuid
    LIMIT 1;
  `;

  if (existing.length === 0) {
    throw new Error("Data permohonan booking tidak ditemukan.");
  }

  const row = existing[0]!;
  const isPast = new Date(row.requested_end_at).getTime() < Date.now();
  const isFinished =
    row.status === "approved" || row.status === "rejected" || row.status === "cancelled";

  if (!isFinished && !isPast) {
    throw new Error(
      "Permohonan yang masih menunggu persetujuan untuk jadwal mendatang tidak dapat dihapus langsung. Setujui atau tolak terlebih dahulu."
    );
  }

  await tx`
    DELETE FROM bookings
    WHERE id = ${bookingId}::uuid AND owner_id = ${ownerId}::uuid;
  `;

  return { deleted: true, id: bookingId };
}
