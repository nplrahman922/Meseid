import { createModuleLogger } from "../logs";
import { enqueueSystemLogToDb } from "../logs/db-log-sink";
import { runDispatchDueRemindersJob } from "../modules/owner/jadwal/workers/dispatch-due-reminders.job";
import { runBackgroundGoogleSyncJob } from "../modules/owner/jadwal/workers/background-google-sync.job";

const schedLogger = createModuleLogger("schedule-reminder-scheduler");

let dispatchTimer: ReturnType<typeof setInterval> | null = null;
let googleSyncTimer: ReturnType<typeof setInterval> | null = null;
let isDispatchRunning = false;
let isGoogleSyncRunning = false;

/**
 * Memulai worker pengingat jadwal (tiap 30 detik) dan background sync Google Calendar (tiap 5 menit).
 */
export function startScheduleReminderScheduler(
  dispatchIntervalSeconds = 30,
  googleSyncIntervalMinutes = 5
) {
  if (dispatchTimer || googleSyncTimer) return;

  schedLogger.info(
    `Menjalankan ScheduleReminderScheduler (dispatch=${dispatchIntervalSeconds}s, gcalSync=${googleSyncIntervalMinutes}m)`
  );

  const runDispatchSafe = async () => {
    if (isDispatchRunning) return;
    isDispatchRunning = true;
    try {
      const res = await runDispatchDueRemindersJob();
      if (res.claimed > 0) {
        schedLogger.info("Batch pengingat selesai diproses", res);
        enqueueSystemLogToDb(
          "info",
          "schedule-reminder-scheduler",
          `Batch pengingat jadwal terkirim (${res.sent}/${res.claimed} sukses).`,
          { code: "SCHEDULE_REMINDER_BATCH_OK", claimed: res.claimed, sent: res.sent, failed: res.failed }
        );
      }
    } catch (err: any) {
      schedLogger.error(`Error dispatch pengingat: ${err.message}`, err);
    } finally {
      isDispatchRunning = false;
    }
  };

  const runGoogleSyncSafe = async () => {
    if (isGoogleSyncRunning) return;
    isGoogleSyncRunning = true;
    try {
      const res = await runBackgroundGoogleSyncJob();
      if (res.syncedOwners > 0) {
        schedLogger.info("Background Google Calendar sync selesai", res);
        enqueueSystemLogToDb(
          "info",
          "google-workspace",
          `Sinkronisasi berkala Google Calendar selesai (${res.syncedOwners}/${res.totalOwners} tenant).`,
          { code: "GOOGLE_CALENDAR_SYNC_OK", totalOwners: res.totalOwners, syncedOwners: res.syncedOwners, failedOwners: res.failedOwners }
        );
      }
    } catch (err: any) {
      schedLogger.error(`Error background Google sync: ${err.message}`, err);
    } finally {
      isGoogleSyncRunning = false;
    }
  };

  setTimeout(runDispatchSafe, 5_000);
  dispatchTimer = setInterval(runDispatchSafe, dispatchIntervalSeconds * 1000);
  googleSyncTimer = setInterval(runGoogleSyncSafe, googleSyncIntervalMinutes * 60 * 1000);
}
