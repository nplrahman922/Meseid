import { Tx } from "../../../../db/client";
import { GoogleCalendarClient } from "../../../../adapters/google-calendar";
import { createModuleLogger } from "../../../../logs";
import { normalizeOwnerTimezone } from "../../../chat/pipeline/schedule-timezone.util";
import { checkScheduleAvailabilityAction } from "./check-schedule-availability.action";
import { syncScheduleRemindersAction } from "./sync-schedule-reminders.action";
import type { CreateScheduleInput, ScheduleRecord } from "../jadwal.types";

const scheduleLogger = createModuleLogger("create-schedule");

/**
 * Membuat jadwal baru setelah memeriksa deteksi tabrakan waktu (DB lokal + Google FreeBusy).
 * Jika akun Google Calendar terhubung, acara juga disinkronkan ke Google Calendar milik owner.
 */
export async function createScheduleAction(
  tx: Tx,
  ownerId: string,
  input: CreateScheduleInput
): Promise<ScheduleRecord & { googleSyncWarning?: string }> {
  const startDate = new Date(input.start_at);
  const endDate = new Date(input.end_at);

  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    throw new Error("Format waktu mulai/selesai tidak valid.");
  }

  if (endDate <= startDate) {
    throw new Error("Waktu selesai jadwal harus lebih lambat dari waktu mulai.");
  }

  const viewerGroupChatId =
    input.origin_chat_type === "group" && input.origin_chat_id?.trim()
      ? input.origin_chat_id.trim()
      : null;

  const avail = await checkScheduleAvailabilityAction(
    tx,
    ownerId,
    input.start_at,
    input.end_at,
    viewerGroupChatId ? { viewerGroupChatId } : undefined
  );
  if (!avail.available) {
    throw new Error(
      `Slot waktu yang dipilih bertabrakan dengan ${avail.conflictTitle || "agenda yang sudah terkonfirmasi"}.`
    );
  }

  const ownerRows = await tx<{ timezone: string | null }[]>`
    SELECT timezone FROM owners WHERE id = ${ownerId} LIMIT 1;
  `;
  const ownerTz = normalizeOwnerTimezone(ownerRows[0]?.timezone);

  let googleEventId: string | null = null;
  let googleSyncWarning: string | undefined;
  const calRes = await GoogleCalendarClient.createCalendarEventDetailed(tx, ownerId, {
    summary: input.title,
    description: input.description,
    start: { dateTime: startDate.toISOString(), timeZone: ownerTz },
    end: { dateTime: endDate.toISOString(), timeZone: ownerTz },
  });

  if (calRes.ok && calRes.data?.id) {
    googleEventId = calRes.data.id;
  } else if (calRes.errorCode && calRes.errorCode !== "NOT_CONNECTED") {
    googleSyncWarning =
      calRes.errorCode === "NO_SCOPE" || calRes.errorCode === "TOKEN_INVALID"
        ? "Izin/token Google Calendar kedaluwarsa atau perlu dihubungkan ulang."
        : calRes.errorMessage || "Gagal menyinkronkan ke Google Calendar.";
    scheduleLogger.warn(`Agenda disimpan lokal namun gagal push ke Google Calendar (${calRes.errorCode})`, {
      ownerId,
      errorMessage: calRes.errorMessage,
    });
  }

  const overrideLeads =
    input.reminder_minutes_override === undefined || input.reminder_minutes_override === null
      ? null
      : Array.from(
          new Set(
            input.reminder_minutes_override
              .map((n) => Math.round(Number(n)))
              .filter((n) => Number.isFinite(n) && n > 0 && n <= 10080)
          )
        ).sort((a, b) => b - a);
  const overridePgLiteral =
    overrideLeads === null ? null : `{${overrideLeads.join(",")}}`;
  const notifyOverride =
    input.notify_on_start_override === undefined ? null : input.notify_on_start_override;

  const originChannel = input.origin_channel ?? null;
  const originChatId = input.origin_chat_id?.trim() || null;
  const originChatType = input.origin_chat_type ?? null;
  const createdBySenderId = input.created_by_sender_id?.trim() || null;
  const createdByName = input.created_by_name?.trim() || null;

  const inserted = await tx<ScheduleRecord[]>`
    INSERT INTO schedules (
      owner_id,
      google_event_id,
      title,
      start_at,
      end_at,
      status,
      source,
      reminder_minutes_override,
      notify_on_start_override,
      origin_channel,
      origin_chat_id,
      origin_chat_type,
      created_by_sender_id,
      created_by_name
    )
    VALUES (
      ${ownerId},
      ${googleEventId},
      ${input.title},
      ${startDate.toISOString()}::timestamptz,
      ${endDate.toISOString()}::timestamptz,
      'confirmed',
      ${input.source || "dashboard"},
      ${overridePgLiteral}::integer[],
      ${notifyOverride}::boolean,
      ${originChannel},
      ${originChatId},
      ${originChatType},
      ${createdBySenderId},
      ${createdByName}
    )
    RETURNING id, owner_id, google_event_id, title, start_at, end_at, status, source,
              reminder_minutes_override, notify_on_start_override,
              origin_channel, origin_chat_id, origin_chat_type, created_by_sender_id, created_by_name,
              created_at, updated_at;
  `;

  const created = inserted[0]!;
  await syncScheduleRemindersAction(tx, ownerId, created.id);
  return googleSyncWarning ? { ...created, googleSyncWarning } : created;
}
