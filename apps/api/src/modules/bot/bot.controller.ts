import { withSystemContext, type Tx } from "../../db/client";
import { encryptBytes } from "../../lib/crypto";
import { createModuleLogger, successResponse, handleOwnerValidationError } from "../../logs";
import { sendOtp, verifyOtp } from "./bot.otp.service";
import {
  getWhatsappStatus,
  resetWhatsappSession,
  verifyTelegramBotToken,
} from "./bot.gateway.client";
import {
  normalizeTelegramBotTokenInput,
  formatTelegramVerifyErrorMessage,
} from "./helpers/telegram-token-input.helper";
import { releaseStaleChannelConnectionAction } from "./actions/release-stale-channel-connection.action";

const botCtrlLogger = createModuleLogger("bot-controller");

/**
 * Controller for GET /api/bot/whatsapp/status
 */
export async function getWhatsappStatusController({
  owner,
  runOwnerTx,
}: {
  query?: { sessionId?: string };
  owner: { id: string };
  runOwnerTx?: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
}) {
  let sessionId = `owner_${owner.id.replace(/-/g, "_")}`;

  // Jika owner telah memiliki sambungan aktif di channel_connections, utamakan session_ref tersebut
  if (runOwnerTx) {
    try {
      const existing = await runOwnerTx(async (tx) => {
        return await tx<{ session_ref: string | null }[]>`
          SELECT session_ref FROM channel_connections
          WHERE owner_id = ${owner.id}::uuid
            AND channel = 'whatsapp'
            AND status = 'connected'
            AND session_ref IS NOT NULL
          LIMIT 1;
        `;
      });
      if (existing.length > 0 && existing[0].session_ref) {
        sessionId = existing[0].session_ref;
      }
    } catch {
      // Tetap gunakan sessionId berbasis owner
    }
  }

  const result = await getWhatsappStatus(sessionId);
  return successResponse({
    whatsapp: result,
  });
}

/**
 * Controller for POST /api/bot/whatsapp/reset
 */
export async function resetWhatsappSessionController({
  owner,
  runOwnerTx,
  set,
}: {
  body?: { sessionId?: string };
  owner: { id: string };
  runOwnerTx?: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  const targetSessionId = `owner_${owner.id.replace(/-/g, "_")}`;

  // Perbarui session_ref di database jika owner mereset sesi
  if (runOwnerTx) {
    try {
      await runOwnerTx(async (tx) => {
        await tx`
          UPDATE channel_connections
          SET session_ref = ${targetSessionId},
              status = 'disconnected',
              updated_at = now()
          WHERE owner_id = ${owner.id}::uuid
            AND channel = 'whatsapp';
        `;
      });
    } catch {
      // Abaikan jika belum ada row di channel_connections
    }
  }

  const result = await resetWhatsappSession(targetSessionId);
  if (!result.success) {
    set.status = 500;
    return {
      status: "error",
      error: "RESET_FAILED",
      message: result.error || "Gagal mereset sesi WhatsApp.",
    };
  }
  return successResponse(
    {
      sessionStatus: result.status || "connecting",
      sessionId: targetSessionId,
    },
    "Sesi WhatsApp berhasil direset. Silakan pindai QR Code."
  );
}

/**
 * Controller for POST /api/bot/telegram/verify
 */
export async function verifyTelegramTokenController({
  body,
  owner,
  runOwnerTx,
  set,
}: {
  body: { token: string };
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  const normalized = normalizeTelegramBotTokenInput(body?.token || "");
  if (!normalized.token || !normalized.botIdPrefix) {
    botCtrlLogger.warn("Verifikasi token Telegram ditolak: format token tidak valid", {
      action: "telegram_verify_invalid_format",
      ownerId: owner?.id,
      reasonCode: normalized.reasonCode,
      inputLength: (body?.token || "").trim().length,
    });
    set.status = 400;
    return {
      status: "error",
      error: "INVALID_TELEGRAM_TOKEN",
      message: normalized.errorMessage || "Format token bot Telegram tidak valid.",
    };
  }

  const cleanToken = normalized.token;

  // Guard 1 bot = 1 owner (AGENTS.md): cegah klaim bot Telegram milik bisnis aktif lain
  if (owner?.id) {
    const existingOwner = await withSystemContext(async (tx) => {
      const [row] = await tx<{ owner_id: string; business_name: string }[]>`
        SELECT cc.owner_id, o.business_name
        FROM channel_connections cc
        JOIN owners o ON o.id = cc.owner_id
        WHERE cc.channel = 'telegram'
          AND cc.status = 'connected'
          AND (
            cc.external_account_id = ${normalized.botIdPrefix!}
            OR cc.external_account_id LIKE ${normalized.botIdPrefix! + ":%"}
            OR cc.session_ref = ${`session_tg_${normalized.botIdPrefix!}`}
          )
          AND cc.owner_id != ${owner.id}::uuid
          AND o.status = 'active'
        LIMIT 1;
      `;
      return row || null;
    });

    if (existingOwner) {
      botCtrlLogger.warn(
        `Konflik kepemilikan bot Telegram ID ${normalized.botIdPrefix}: sudah terikat pada owner lain`,
        {
          action: "telegram_verify_conflict",
          ownerId: owner.id,
          botId: normalized.botIdPrefix,
        }
      );
      set.status = 409;
      return {
        status: "error",
        error: "CHANNEL_CONFLICT",
        message:
          "Bot Telegram ini sudah terhubung dengan akun bisnis Meseid lain. Gunakan bot Telegram baru dari @BotFather untuk akun ini.",
      };
    }
  }

  const result = await verifyTelegramBotToken(cleanToken);
  if (!result.success) {
    botCtrlLogger.warn(
      `Verifikasi token Telegram gagal pada Bot Gateway (botId=${normalized.botIdPrefix}): ${result.error || "unknown"}`,
      {
        action: "telegram_verify_failed",
        ownerId: owner?.id,
        botId: normalized.botIdPrefix,
        gatewayError: result.error,
      }
    );
    set.status = 400;
    return {
      status: "error",
      error: "INVALID_TELEGRAM_TOKEN",
      message: formatTelegramVerifyErrorMessage(result.error),
    };
  }

  // Ikat botId & token Telegram terenkripsi ke owner di channel_connections
  if (result.botId && owner?.id) {
    const encryptedToken = encryptBytes(cleanToken);
    const botIdStr = String(result.botId).trim();

    // Lepaskan baris lama (disconnected) milik owner lain secara RLS-compliant
    // agar INSERT tidak melanggar trigger immutability owner_id (P0001) maupun 42501.
    await releaseStaleChannelConnectionAction({
      channel: "telegram",
      externalAccountId: botIdStr,
      currentOwnerId: owner.id,
    });

    await runOwnerTx(async (tx) => {
      // Bersihkan entri Telegram lama milik owner ini selain botId aktif
      await tx`
        DELETE FROM channel_connections
        WHERE owner_id = ${owner.id}::uuid
          AND channel = 'telegram'
          AND external_account_id != ${botIdStr};
      `;

      await tx`
        INSERT INTO channel_connections (
          owner_id,
          channel,
          external_account_id,
          status,
          session_ref,
          credentials_enc
        )
        VALUES (
          ${owner.id}::uuid,
          'telegram',
          ${botIdStr},
          'connected',
          ${`session_tg_${botIdStr}`},
          ${encryptedToken}
        )
        ON CONFLICT (channel, external_account_id)
        DO UPDATE SET
          session_ref = ${`session_tg_${botIdStr}`},
          credentials_enc = ${encryptedToken},
          status = 'connected',
          updated_at = now();
      `;
    });
  }

  return successResponse(result, "Token bot Telegram berhasil diverifikasi.");
}

/**
 * Controller for POST /api/bot/otp/send
 */
export async function sendOtpController({
  body,
  owner,
  runOwnerTx,
  set,
}: {
  body: {
    phone: string;
    channel?: "whatsapp" | "telegram";
  };
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  if (!body.phone || body.phone.trim().length === 0) {
    return handleOwnerValidationError(set, "Nomor telepon wajib diisi.", "phone");
  }

  const result = await runOwnerTx(async (tx) => {
    return await sendOtp(tx, {
      ownerId: owner.id,
      phone: body.phone,
      channel: body.channel || "whatsapp",
    });
  });

  return successResponse(result, "Kode OTP berhasil dikirim.");
}

/**
 * Controller for POST /api/bot/otp/verify
 */
export async function verifyOtpController({
  body,
  owner,
  runOwnerTx,
  set,
}: {
  body: {
    phone: string;
    code: string;
  };
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  if (!body.phone || body.phone.trim().length === 0) {
    return handleOwnerValidationError(set, "Nomor telepon wajib diisi.", "phone");
  }

  if (!body.code || body.code.trim().length !== 6) {
    return handleOwnerValidationError(set, "Kode OTP harus berupa 6 digit angka.", "code");
  }

  const result = await runOwnerTx(async (tx) => {
    return await verifyOtp(tx, {
      ownerId: owner.id,
      phone: body.phone,
      code: body.code,
    });
  });

  if (!result.success) {
    set.status = 400;
    return {
      status: "error",
      error: "INVALID_OTP",
      message: result.error || "Kode OTP tidak valid atau sudah kedaluwarsa.",
    };
  }

  return successResponse({ verified: true }, "Nomor telepon berhasil diverifikasi.");
}
