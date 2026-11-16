import { Tx } from "../../../../db/client";
import { GoogleCalendarClient } from "../../../../adapters/google-calendar";
import { createModuleLogger } from "../../../../logs";

const availLogger = createModuleLogger("jadwal-availability");

export interface ScheduleAvailabilityResult {
  available: boolean;
  source?: "local" | "google";
  conflictTitle?: string | null;
  googleWarning?: string;
}

/**
 * Memeriksa ketersediaan slot waktu di database lokal (fn_check_conflict) dan Google Calendar FreeBusy.
 */
export async function checkScheduleAvailabilityAction(
  tx: Tx,
  ownerId: string,
  startAtIso: string,
  endAtIso: string
): Promise<ScheduleAvailabilityResult> {
  const localConflicts = await tx<{ id: string; title: string }[]>`
    SELECT id, title
    FROM schedules
    WHERE owner_id = ${ownerId}
      AND status = 'confirmed'
      AND start_at < ${endAtIso}::timestamptz
      AND end_at > ${startAtIso}::timestamptz
    LIMIT 1;
  `;

  if (localConflicts.length > 0) {
    return {
      available: false,
      source: "local",
      conflictTitle: localConflicts[0].title,
    };
  }

  const freeBusy = await GoogleCalendarClient.queryFreeBusyDetailed(
    tx,
    ownerId,
    startAtIso,
    endAtIso
  );

  if (freeBusy.ok && freeBusy.data && freeBusy.data.length > 0) {
    return {
      available: false,
      source: "google",
      conflictTitle: "Agenda Google Calendar",
    };
  }

  if (!freeBusy.ok && freeBusy.errorCode && freeBusy.errorCode !== "NOT_CONNECTED") {
    availLogger.warn(`Pengecekan FreeBusy Google gagal (${freeBusy.errorCode})`, {
      ownerId,
      errorMessage: freeBusy.errorMessage,
    });
    return {
      available: true,
      googleWarning: freeBusy.errorMessage,
    };
  }

  return { available: true };
}
