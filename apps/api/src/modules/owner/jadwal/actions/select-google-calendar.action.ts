import { Tx } from "../../../../db/client";

/**
 * Memilih kalender Google target untuk sinkronisasi & pembuatan event milik owner.
 */
export async function selectGoogleCalendarAction(
  tx: Tx,
  ownerId: string,
  calendarId: string
): Promise<{ calendarId: string }> {
  const cleanId = calendarId.trim();
  if (!cleanId) {
    throw new Error("calendarId tidak boleh kosong.");
  }

  const updated = await tx<{ calendar_id: string | null }[]>`
    UPDATE google_connections
    SET calendar_id = ${cleanId},
        updated_at = now()
    WHERE owner_id = ${ownerId}
      AND status = 'connected'
    RETURNING calendar_id;
  `;

  if (updated.length === 0) {
    throw new Error("Akun Google belum terhubung.");
  }

  return { calendarId: updated[0]!.calendar_id || cleanId };
}
