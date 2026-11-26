import { withSystemContext } from "../../db/client";
import { createModuleLogger } from "../../logs";
import { enqueueSystemLogToDb } from "../../logs/db-log-sink";
import { fetchLiveUsdIdrAction } from "./actions/fetch-live-usd-idr.action";

const fxSchedulerLogger = createModuleLogger("fx-scheduler");
let fxInterval: Timer | null = null;

export function startFxRateSyncScheduler(intervalHours = 2): { stop: () => void } {
  if (fxInterval) clearInterval(fxInterval);

  const runSync = async () => {
    try {
      const res = await withSystemContext((tx) => fetchLiveUsdIdrAction(tx));
      fxSchedulerLogger.info(`FX Oracle USD/IDR sync (${res.source}): Rp ${res.rate}`);
      enqueueSystemLogToDb(
        "info",
        "fx-scheduler",
        `Sinkronisasi kurs FX Oracle USD/IDR berhasil: Rp ${Math.round(res.rate).toLocaleString("id-ID")}`,
        { code: "FX_ORACLE_SYNC_OK", source: res.source, rateIdr: res.rate }
      );
    } catch (err: any) {
      fxSchedulerLogger.warn(`FX Oracle sync gagal: ${err?.message || err}`);
    }
  };

  // Sinkronisasi awal setelah startup non-blocking + interval berkala
  setTimeout(runSync, 5000);
  fxInterval = setInterval(runSync, Math.max(1, intervalHours) * 3600 * 1000);

  return {
    stop: () => {
      if (fxInterval) {
        clearInterval(fxInterval);
        fxInterval = null;
      }
    },
  };
}
