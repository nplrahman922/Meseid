import { withSystemContext } from "../db/client";
import { publishAdminRealtimeEvent } from "../modules/realtime";

const SENSITIVE_KEY_RE =
  /password|secret|token|apikey|api_key|authorization|cookie|content|prompt|reply|messages|rawcontent|base64|phone|jid/i;

const CRITICAL_ALERT_COMPONENTS: Record<
  string,
  { severity: "high" | "critical"; titlePrefix: string }
> = {
  "ai-gateway-client": { severity: "high", titlePrefix: "Gangguan Provider AI Gateway" },
  "chat-service": { severity: "high", titlePrefix: "Kegagalan Pipeline Chat AI" },
  "midtrans-adapter": { severity: "critical", titlePrefix: "Gangguan Pembayaran Midtrans" },
  "google-calendar-auth": { severity: "high", titlePrefix: "Kegagalan OAuth Google Calendar" },
  "google-workspace": { severity: "high", titlePrefix: "Kegagalan Sinkronisasi Google Workspace" },
  "bot-gateway": { severity: "critical", titlePrefix: "Gangguan Koneksi Bot Gateway" },
  "bot-whatsapp": { severity: "high", titlePrefix: "Gangguan Koneksi Bot WhatsApp" },
  "bot-telegram": { severity: "high", titlePrefix: "Gangguan Koneksi Bot Telegram" },
  "billing-usage-meter": { severity: "high", titlePrefix: "Kegagalan Pencatatan Billing AI" },
  "ai-scheduler": { severity: "medium" as any, titlePrefix: "Gangguan Scheduler Katalog AI" },
};

const DEDUP_WINDOW_MS = 30_000;
const INFO_DEDUP_WINDOW_MS = 300_000;
const recentLogKeys = new Map<string, number>();
let activeDbWrites = 0;

export function redactSensitiveText(raw: string): string {
  return raw
    .replace(/\b(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, "$1[REDACTED]")
    .replace(/\b(sk-|gsk_|vck_|hf_|AIza)[A-Za-z0-9_-]{8,}/g, "$1[REDACTED]")
    .slice(0, 600);
}

export function sanitizeLogMetadata(
  context?: Record<string, any>,
  err?: any
): Record<string, any> {
  const safe: Record<string, any> = {};
  if (context && typeof context === "object") {
    for (const [k, v] of Object.entries(context)) {
      if (SENSITIVE_KEY_RE.test(k)) continue;
      if (v === null || typeof v === "number" || typeof v === "boolean") {
        safe[k] = v;
      } else if (typeof v === "string") {
        safe[k] = redactSensitiveText(v).slice(0, 200);
      }
    }
  }
  if (err) {
    const errName = err instanceof Error ? err.name : undefined;
    const errMsg = err instanceof Error ? err.message : String(err);
    if (errName) safe.errorName = errName;
    safe.errorSummary = redactSensitiveText(errMsg).slice(0, 260);
  }
  return safe;
}

function deriveErrorCode(moduleName: string, context?: Record<string, any>, message?: string): string {
  if (typeof context?.code === "string" && context.code.trim()) {
    return context.code.trim().toUpperCase().slice(0, 64);
  }
  if (typeof context?.action === "string" && context.action.trim()) {
    return `${moduleName}_${context.action}`.toUpperCase().replace(/[^A-Z0-9_]+/g, "_").slice(0, 64);
  }
  const httpMatch = message?.match(/HTTP\s+(\d{3})/i);
  if (httpMatch) {
    return `${moduleName}_HTTP_${httpMatch[1]}`.toUpperCase().replace(/[^A-Z0-9_]+/g, "_").slice(0, 64);
  }
  return `${moduleName}_EVENT`.toUpperCase().replace(/[^A-Z0-9_]+/g, "_").slice(0, 64);
}

/**
 * Mengirim log WARN/ERROR dari ModuleLogger ke tabel `system_logs` (serta auto-alert ter-deduplikasi)
 * secara asynchronous non-blocking & Zero-PII.
 */
export function enqueueSystemLogToDb(
  level: "info" | "warn" | "error",
  moduleName: string,
  message: string,
  context?: Record<string, any>,
  err?: any
): void {
  if (process.env.NODE_ENV === "test" || process.env.DISABLE_DB_LOG_SINK === "true") {
    return;
  }
  // Cegah rekursi atau overload saat DB sedang sibuk
  if (activeDbWrites >= 6) return;

  const component = (moduleName || "system").toLowerCase().slice(0, 64);
  if (component === "db-log-sink" || component === "database") return;

  const cleanMessage = redactSensitiveText(message || "");
  const dedupKey = `${level}:${component}:${cleanMessage.slice(0, 80)}`;
  const now = Date.now();
  const dedupWindow = level === "info" ? INFO_DEDUP_WINDOW_MS : DEDUP_WINDOW_MS;
  const prev = recentLogKeys.get(dedupKey);
  if (prev && now - prev < dedupWindow) {
    return;
  }
  recentLogKeys.set(dedupKey, now);
  if (recentLogKeys.size > 200) {
    for (const [k, ts] of recentLogKeys.entries()) {
      if (now - ts > DEDUP_WINDOW_MS * 2) recentLogKeys.delete(k);
    }
  }

  const code = deriveErrorCode(component, context, cleanMessage);
  const metadata = sanitizeLogMetadata(context, err);

  activeDbWrites += 1;
  queueMicrotask(() => {
    withSystemContext(async (tx) => {
      await tx`
        INSERT INTO system_logs (level, component, code, message, metadata)
        VALUES (${level}, ${component}, ${code}, ${cleanMessage}, ${tx.json(metadata)});
      `;

      const alertSpec = level === "error" ? CRITICAL_ALERT_COMPONENTS[component] : undefined;
      if (alertSpec) {
        const title = `${alertSpec.titlePrefix} (${code})`;
        const [existingOpen] = await tx<{ id: string }[]>`
          SELECT id FROM alerts
          WHERE status = 'open'
            AND title = ${title}
            AND created_at >= NOW() - INTERVAL '6 hours'
          LIMIT 1;
        `;
        if (!existingOpen) {
          const sev =
            alertSpec.severity === "critical" || alertSpec.severity === "high"
              ? alertSpec.severity
              : "medium";
          await tx`
            INSERT INTO alerts (severity, title, description, status)
            VALUES (${sev}, ${title}, ${cleanMessage}, 'open');
          `;
        }
      }
      if (level === "warn" || level === "error") {
        publishAdminRealtimeEvent(["admin-ops", "admin-overview"], `system_log_${level}`);
      }
    })
      .catch(() => {
        // Silent fail: DB sink tidak boleh pernah menjatuhkan aplikasi utama
      })
      .finally(() => {
        activeDbWrites = Math.max(0, activeDbWrites - 1);
      });
  });
}
