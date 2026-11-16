import { withSystemContext } from "../../../../db/client";
import { createModuleLogger } from "../../../../logs";
import { stripStaleCalendarScopes } from "../../../auth/actions/verify-calendar-scope.helper";
import { GoogleSyncError, syncGoogleCalendarAction } from "../actions/sync-google-calendar.action";

const syncJobLogger = createModuleLogger("background-google-sync");

/**
 * Menyinkronkan Google Calendar secara berkala untuk seluruh owner yang memiliki
 * koneksi aktif dan scope kalender, agar agenda baru dari HP/web Google Calendar
 * otomatis membentuk antrean pengingat Meseid.
 */
export async function runBackgroundGoogleSyncJob(): Promise<{
  totalOwners: number;
  syncedOwners: number;
  failedOwners: number;
}> {
  const ownerIds = await withSystemContext(async (tx) => {
    const rows = await tx<{ owner_id: string }[]>`
      SELECT owner_id
      FROM google_connections
      WHERE status = 'connected'
        AND (refresh_token_enc IS NOT NULL OR access_token_enc IS NOT NULL)
        AND EXISTS (
          SELECT 1 FROM unnest(scopes) s
          WHERE s ILIKE '%calendar%'
        )
      ORDER BY updated_at ASC
      LIMIT 50;
    `;
    return rows.map((r) => r.owner_id);
  });

  let syncedOwners = 0;
  let failedOwners = 0;

  for (const ownerId of ownerIds) {
    try {
      await withSystemContext(async (tx) => {
        await syncGoogleCalendarAction(tx, ownerId);
      });
      syncedOwners++;
    } catch (err: any) {
      failedOwners++;
      if (err instanceof GoogleSyncError && err.errorCode === "NO_SCOPE") {
        await stripStaleCalendarScopes(ownerId).catch(() => {});
      }
      syncJobLogger.warn(`Background Google sync gagal untuk owner ${ownerId}: ${err.message}`);
    }
  }

  return {
    totalOwners: ownerIds.length,
    syncedOwners,
    failedOwners,
  };
}
