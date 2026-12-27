import { Elysia } from "elysia";
import { env } from "./config/env";
import { apiRoutes } from "./routes";
import { createModuleLogger, errorResponse } from "./logs";
import { redactSecrets } from "./lib/security-sanitize";
import { enqueueSystemLogToDb } from "./logs/db-log-sink";
import { startAiModelSyncScheduler } from "./lib/scheduler";
import { startScheduleReminderScheduler } from "./lib/schedule-reminder.scheduler";
import { startProactiveFollowupScheduler } from "./lib/proactive-followup.scheduler";
import { startFxRateSyncScheduler } from "./modules/fx";

export const app = new Elysia()
  .onError(({ code, error, set, request }) => {
    const url = new URL(request.url);
    // Otomatis deteksi modul dari path (misal: /api/auth -> auth, /api/owner -> owner)
    const segments = url.pathname.replace(/^\//, "").split("/");
    const moduleName = segments[0] === "api" && segments[1] ? segments[1] : "system";
    const moduleLogger = createModuleLogger(moduleName);
    const safeErrMessage = redactSecrets(error instanceof Error ? error.message : String(error || ""));

    moduleLogger.error(`[System Error] ${code} on ${request.method} ${url.pathname}: ${safeErrMessage}`, undefined, {
      code,
      path: url.pathname,
      method: request.method,
      module: moduleName,
    });

    if (code === "NOT_FOUND") {
      return errorResponse(set, "NOT_FOUND", "Endpoint yang Anda tuju tidak ditemukan.", 404);
    }

    if (code === "VALIDATION") {
      return errorResponse(
        set,
        "VALIDATION_ERROR",
        env.NODE_ENV === "production"
          ? "Validasi parameter permintaan gagal."
          : safeErrMessage || "Validasi parameter gagal.",
        400
      );
    }

    return errorResponse(
      set,
      "INTERNAL_SERVER_ERROR",
      env.NODE_ENV === "production"
        ? "Terjadi kesalahan internal pada server."
        : safeErrMessage || "Terjadi kesalahan internal pada server.",
      500
    );
  })
  .get("/", () => "Meseid API Service")
  .get("/health", () => ({
    status: "ok",
    version: process.env.APP_VERSION || "dev",
    commit: process.env.APP_COMMIT_SHA || "local",
  }))
  .get("/api/health", () => ({
    status: "ok",
    version: process.env.APP_VERSION || "dev",
    commit: process.env.APP_COMMIT_SHA || "local",
  }))
  .use(apiRoutes);

if (import.meta.main) {
  app.listen(env.PORT);
  console.log(
    `🦊 Elysia is running at http://${app.server?.hostname}:${app.server?.port}`
  );
  enqueueSystemLogToDb("info", "api-server", "Meseid API server aktif dan menerima koneksi.", {
    code: "API_SERVER_STARTED",
    port: Number(env.PORT),
  });
  startAiModelSyncScheduler(24);
  startScheduleReminderScheduler(30, 5);
  startProactiveFollowupScheduler(15, 60);
  startFxRateSyncScheduler(2);
}

