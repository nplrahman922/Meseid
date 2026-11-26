import { Tx } from "../../../../db/client";
import { GoogleCalendarClient, GoogleCalendarEvent } from "../../../../adapters/google-calendar";
import { createModuleLogger } from "../../../../logs";
import {
  normalizeOwnerTimezone,
  zonedDateTimeToUtc,
} from "../../../chat/pipeline/schedule-timezone.util";
import { syncScheduleRemindersAction } from "./sync-schedule-reminders.action";
import type { GoogleCalendarSyncResult } from "../jadwal.types";

const syncLogger = createModuleLogger("sync-google-calendar");

export class GoogleSyncError extends Error {
  constructor(
    public readonly errorCode: string,
    message: string,
    public readonly httpStatus = 400
  ) {
    super(message);
    this.name = "GoogleSyncError";
  }
}

function parseEventWindow(
  ev: GoogleCalendarEvent,
  ownerTz: string
): { startAt: Date; endAt: Date } | null {
  if (ev.start?.dateTime && ev.end?.dateTime) {
    const startAt = new Date(ev.start.dateTime);
    const endAt = new Date(ev.end.dateTime);
    if (!Number.isNaN(startAt.getTime()) && !Number.isNaN(endAt.getTime()) && endAt > startAt) {
      return { startAt, endAt };
    }
    return null;
  }

  if (ev.start?.date && ev.end?.date) {
    const sMatch = ev.start.date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const eMatch = ev.end.date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!sMatch || !eMatch) return null;
    const startAt = zonedDateTimeToUtc(
      Number(sMatch[1]),
      Number(sMatch[2]) - 1,
      Number(sMatch[3]),
      0,
      0,
      ownerTz
    );
    const endAt = zonedDateTimeToUtc(
      Number(eMatch[1]),
      Number(eMatch[2]) - 1,
      Number(eMatch[3]),
      0,
      0,
      ownerTz
    );
    if (endAt > startAt) return { startAt, endAt };
  }

  return null;
}

/**
 * Sinkronisasi dua arah: menarik acara terbaru (termasuk All-Day) & merekonsiliasi penghapusan dari Google Calendar.
 */
export async function syncGoogleCalendarAction(
  tx: Tx,
  ownerId: string
): Promise<GoogleCalendarSyncResult & { success: boolean }> {
  const timeMin = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const timeMax = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

  const ownerRows = await tx<{ timezone: string | null }[]>`
    SELECT timezone FROM owners WHERE id = ${ownerId} LIMIT 1;
  `;
  const ownerTz = normalizeOwnerTimezone(ownerRows[0]?.timezone);

  const eventsRes = await GoogleCalendarClient.listCalendarEventsDetailed(
    tx,
    ownerId,
    timeMin,
    timeMax
  );

  if (!eventsRes.ok) {
    const status =
      eventsRes.errorCode === "TOKEN_INVALID" || eventsRes.errorCode === "NO_SCOPE"
        ? 401
        : eventsRes.errorCode === "NOT_CONNECTED"
          ? 400
          : 502;
    throw new GoogleSyncError(
      eventsRes.errorCode || "API_ERROR",
      eventsRes.errorMessage || "Gagal mengambil agenda dari Google Calendar.",
      status
    );
  }

  const events = eventsRes.data || [];
  const existingRows = await tx<{
    id: string;
    google_event_id: string | null;
    status: string;
    title?: string | null;
    start_at?: Date | string | null;
    end_at?: Date | string | null;
  }[]>`
    SELECT id, google_event_id, status, title, start_at, end_at
    FROM schedules
    WHERE owner_id = ${ownerId}
      AND google_event_id IS NOT NULL
      AND start_at >= ${timeMin}::timestamptz
      AND start_at <= ${timeMax}::timestamptz;
  `;

  const existingMap = new Map(
    existingRows.filter((r) => r.google_event_id).map((r) => [r.google_event_id!, r])
  );
  const activeGoogleIds = new Set<string>();

  let createdCount = 0;
  let updatedCount = 0;
  let cancelledCount = 0;
  let conflictsSkipped = 0;

  for (const ev of events) {
    if (!ev.id) continue;
    if (ev.status === "cancelled") {
      if (existingMap.get(ev.id)?.status === "confirmed") {
        const cancelledScheds = await tx<{ id: string }[]>`
          UPDATE schedules SET status = 'cancelled', updated_at = now()
          WHERE owner_id = ${ownerId} AND google_event_id = ${ev.id}
          RETURNING id;
        `;
        for (const cs of cancelledScheds) {
          await syncScheduleRemindersAction(tx, ownerId, cs.id);
        }
        cancelledCount++;
      }
      continue;
    }

    const window = parseEventWindow(ev, ownerTz);
    if (!window) continue;
    activeGoogleIds.add(ev.id);

    const nextTitle = ev.summary || "Agenda Google Calendar";
    const existing = existingMap.get(ev.id);
    if (
      existing &&
      existing.status === "confirmed" &&
      existing.title !== undefined &&
      existing.start_at !== undefined &&
      existing.end_at !== undefined &&
      existing.title === nextTitle &&
      new Date(existing.start_at as any).getTime() === window.startAt.getTime() &&
      new Date(existing.end_at as any).getTime() === window.endAt.getTime()
    ) {
      continue;
    }

    try {
      const wasExisting = Boolean(existing);
      const upserted = await tx<{ id: string }[]>`
        INSERT INTO schedules (
          owner_id,
          google_event_id,
          title,
          start_at,
          end_at,
          status,
          source
        )
        VALUES (
          ${ownerId},
          ${ev.id},
          ${nextTitle},
          ${window.startAt.toISOString()}::timestamptz,
          ${window.endAt.toISOString()}::timestamptz,
          'confirmed',
          'dashboard'
        )
        ON CONFLICT (owner_id, google_event_id) DO UPDATE
        SET title = EXCLUDED.title,
            start_at = EXCLUDED.start_at,
            end_at = EXCLUDED.end_at,
            status = 'confirmed',
            updated_at = now()
        RETURNING id;
      `;
      if (upserted[0]?.id) {
        await syncScheduleRemindersAction(tx, ownerId, upserted[0].id);
      }
      if (wasExisting) updatedCount++;
      else createdCount++;
    } catch (err: any) {
      conflictsSkipped++;
      syncLogger.warn("Acara Google Calendar dilewati karena bertabrakan dengan jadwal lokal", {
        ownerId,
        googleEventId: ev.id,
        error: err.message,
      });
    }
  }

  for (const row of existingRows) {
    if (row.google_event_id && row.status === "confirmed" && !activeGoogleIds.has(row.google_event_id)) {
      await tx`
        UPDATE schedules SET status = 'cancelled', updated_at = now()
        WHERE id = ${row.id} AND owner_id = ${ownerId};
      `;
      await syncScheduleRemindersAction(tx, ownerId, row.id);
      cancelledCount++;
    }
  }

  await tx`
    UPDATE google_connections
    SET updated_at = now()
    WHERE owner_id = ${ownerId};
  `;

  const syncedCount = createdCount + updatedCount;
  return {
    success: true,
    syncedCount,
    createdCount,
    updatedCount,
    cancelledCount,
    conflictsSkipped,
    message: `Sinkronisasi selesai: ${syncedCount} agenda aktif, ${cancelledCount} dibatalkan${conflictsSkipped ? `, ${conflictsSkipped} bentrok dilewati` : ""}.`,
  };
}
