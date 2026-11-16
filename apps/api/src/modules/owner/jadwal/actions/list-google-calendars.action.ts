import { Tx } from "../../../../db/client";
import { GoogleCalendarClient, GoogleCalendarListItem } from "../../../../adapters/google-calendar";
import { GoogleSyncError } from "./sync-google-calendar.action";

/**
 * Mengambil daftar kalender milik owner dari Google Calendar API.
 */
export async function listGoogleCalendarsAction(
  tx: Tx,
  ownerId: string
): Promise<GoogleCalendarListItem[]> {
  const res = await GoogleCalendarClient.listOwnerCalendars(tx, ownerId);
  if (!res.ok) {
    const status =
      res.errorCode === "TOKEN_INVALID" || res.errorCode === "NO_SCOPE"
        ? 401
        : res.errorCode === "NOT_CONNECTED"
          ? 400
          : 502;
    throw new GoogleSyncError(
      res.errorCode || "API_ERROR",
      res.errorMessage || "Gagal memuat daftar kalender Google.",
      status
    );
  }

  return res.data || [];
}
