import { createModuleLogger } from "../logs";
import { enqueueSystemLogToDb } from "../logs/db-log-sink";
import { runScanInactiveLeadsJob } from "../modules/owner/followup/workers/scan-inactive-leads.job";
import { runNotifyOwnerPendingLeadsJob } from "../modules/owner/followup/workers/notify-owner-pending-leads.job";
import { runDispatchScheduledFollowupsJob } from "../modules/owner/followup/workers/dispatch-scheduled-followups.job";

const schedLogger = createModuleLogger("proactive-followup-scheduler");

let scanTimer: ReturnType<typeof setInterval> | null = null;
let dispatchTimer: ReturnType<typeof setInterval> | null = null;
let isScanning = false;
let isDispatching = false;

/**
 * Menjalankan background scheduler AI Proactive Follow-Up:
 * - Scanner prospek diam + notifikasi Owner (tiap 15 menit)
 * - Dispatcher antrean follow-up terjadwal yang sudah disetujui Owner (tiap 60 detik)
 */
export function startProactiveFollowupScheduler(
  scanIntervalMinutes = 15,
  dispatchIntervalSeconds = 60
) {
  if (scanTimer || dispatchTimer) return;

  schedLogger.info(
    `Menjalankan ProactiveFollowupScheduler (scan=${scanIntervalMinutes}m, dispatch=${dispatchIntervalSeconds}s)`
  );

  const runScanSafe = async () => {
    if (isScanning) return;
    isScanning = true;
    try {
      const scanRes = await runScanInactiveLeadsJob();
      const notifyRes = await runNotifyOwnerPendingLeadsJob();
      if (scanRes.createdTotal > 0 || notifyRes.notified > 0) {
        schedLogger.info("Batch pemindaian prospek selesai", { scanRes, notifyRes });
        enqueueSystemLogToDb(
          "info",
          "proactive-followup-scheduler",
          `Pemindaian prospek selesai (${scanRes.createdTotal} baru, ${notifyRes.notified} notifikasi owner).`,
          { code: "FOLLOWUP_SCAN_BATCH_OK", ...scanRes, ...notifyRes }
        );
      }
    } catch (err: any) {
      schedLogger.error(`Error scan prospek follow-up: ${err.message}`, err);
    } finally {
      isScanning = false;
    }
  };

  const runDispatchSafe = async () => {
    if (isDispatching) return;
    isDispatching = true;
    try {
      const notifyRes = await runNotifyOwnerPendingLeadsJob();
      const res = await runDispatchScheduledFollowupsJob();
      if (res.claimed > 0 || notifyRes.notified > 0) {
        schedLogger.info("Batch pengiriman follow-up selesai", { ...res, notified: notifyRes.notified });
      }
    } catch (err: any) {
      schedLogger.error(`Error dispatch follow-up: ${err.message}`, err);
    } finally {
      isDispatching = false;
    }
  };

  setTimeout(runDispatchSafe, 15_000);
  dispatchTimer = setInterval(runDispatchSafe, dispatchIntervalSeconds * 1000);
  scanTimer = setInterval(runScanSafe, scanIntervalMinutes * 60 * 1000);
}
