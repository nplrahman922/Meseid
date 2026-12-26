import type { Context } from "elysia";
import { verifyInternalSecret, redactSecrets } from "../../lib/security-sanitize";
import { createModuleLogger } from "../../logs";
import { chatService } from "./chat.service";
import type { InboundMessageInput } from "./chat.schema";

const inboundLogger = createModuleLogger("chat-inbound-controller");

export async function inboundChatController(
  ctx: Context<{
    body: InboundMessageInput;
    headers: { "x-internal-secret"?: string };
  }>
) {
  const secretHeader = ctx.headers["x-internal-secret"];

  // 1. Validasi Autentikasi Internal Service Bot <-> API (timing-safe)
  if (!verifyInternalSecret(secretHeader)) {
    ctx.set.status = 401;
    return {
      status: "error",
      reply_text: "Akses ditolak: internal secret tidak valid.",
      error: "Unauthorized internal service",
    };
  }

  // 2. Proses Inbound Message
  try {
    const result = await chatService.processInboundMessage(ctx.body);
    return result;
  } catch (err: any) {
    const safeMsg = redactSecrets(err?.message || "Unknown error");
    inboundLogger.error(
      `Gagal memproses inbound chat (${ctx.body?.channel || "unknown"}:${ctx.body?.sender_id || "unknown"}): ${safeMsg}`,
      undefined
    );
    ctx.set.status = 500;
    return {
      status: "error",
      reply_text:
        "Mohon maaf, sistem asisten Meseid sedang mengalami gangguan. Data belum tersimpan. Silakan coba beberapa saat lagi.",
      error: safeMsg,
    };
  }
}
