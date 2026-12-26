import { verifyInternalSecret } from "../../../../lib/security-sanitize";
import { enqueueSystemLogToDb } from "../../../../logs/db-log-sink";

export async function internalIngestSystemLogController({
  headers,
  body,
  set,
}: {
  headers: Record<string, string | undefined>;
  body: {
    level: "info" | "warn" | "error";
    component: string;
    code?: string;
    message: string;
    metadata?: Record<string, any>;
  };
  set: { status?: number | string };
}) {
  const secret = headers["x-internal-secret"];
  if (!verifyInternalSecret(secret)) {
    set.status = 401;
    return { status: "error", message: "Unauthorized internal service" };
  }

  const level =
    body.level === "error" || body.level === "warn" || body.level === "info"
      ? body.level
      : "warn";
  const component = (body.component || "bot-gateway").trim().toLowerCase().slice(0, 64);
  const message = (body.message || "").trim();
  if (!message) {
    set.status = 400;
    return { status: "error", message: "Message wajib diisi." };
  }

  enqueueSystemLogToDb(level, component, message, {
    ...(body.metadata || {}),
    ...(body.code ? { code: body.code } : {}),
  });

  set.status = 202;
  return { status: "ok", accepted: true };
}
