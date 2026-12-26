import { env } from "../../config/env";
import { createModuleLogger } from "../../logs/logger";

const gatewayLogger = createModuleLogger("bot-gateway-client");

export interface WhatsappStatusResult {
  sessionId: string;
  status: "connecting" | "open" | "close" | "qr_ready" | "logged_out" | "conflict";
  qr: string | null;
  phoneNumber: string | null;
  conflictReason?: string | null;
}

export interface WhatsappGroupsResult {
  sessionId: string;
  connected: boolean;
  status: string;
  groups: Array<{ id: string; subject?: string }>;
  error?: string;
}

export interface TelegramVerifyResult {
  success: boolean;
  botId?: string;
  username?: string;
  firstName?: string;
  error?: string;
}

/**
 * Fetches real-time connection status and QR code for a WhatsApp session from the Bot Gateway.
 */
export async function getWhatsappStatus(sessionId: string): Promise<WhatsappStatusResult> {
  try {
    const res = await fetch(`${env.BOT_INTERNAL_URL}/whatsapp/qr/${sessionId}?format=json`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "x-internal-secret": env.INTERNAL_API_SECRET,
      },
    });

    if (!res.ok) {
      gatewayLogger.warn(`Bot Gateway returned HTTP ${res.status} for WhatsApp status`);
      return {
        sessionId,
        status: "close",
        qr: null,
        phoneNumber: null,
      };
    }

    const data = (await res.json()) as any;
    return {
      sessionId: data.sessionId || sessionId,
      status: data.status || "connecting",
      qr: data.qr || null,
      phoneNumber: data.phoneNumber || null,
      conflictReason: data.conflictReason || null,
    };
  } catch (err: any) {
    gatewayLogger.warn(`Failed to connect to Bot Gateway: ${err.message}`);
    return {
      sessionId,
      status: "close",
      qr: null,
      phoneNumber: null,
    };
  }
}

/**
 * Purges previous session credentials and triggers a fresh QR code generation on the Bot Gateway.
 */
export async function resetWhatsappSession(sessionId: string): Promise<{
  success: boolean;
  message?: string;
  status?: string;
  error?: string;
}> {
  try {
    const res = await fetch(`${env.BOT_INTERNAL_URL}/whatsapp/session/reset/${sessionId}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-secret": env.INTERNAL_API_SECRET,
      },
    });

    const data = (await res.json()) as any;
    if (!res.ok) {
      return {
        success: false,
        error: data.error || `HTTP ${res.status}`,
      };
    }

    return {
      success: true,
      message: data.message,
      status: data.status || "connecting",
    };
  } catch (err: any) {
    gatewayLogger.error(`Failed to reset WhatsApp session via Bot Gateway`, err);
    return {
      success: false,
      error: err.message,
    };
  }
}

/**
 * Validates a custom Telegram bot token via Telegram getMe and registers it into active pool.
 */
export async function verifyTelegramBotToken(token: string): Promise<TelegramVerifyResult> {
  try {
    const res = await fetch(`${env.BOT_INTERNAL_URL}/telegram/verify`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-secret": env.INTERNAL_API_SECRET,
      },
      body: JSON.stringify({ token: token.trim() }),
    });

    const data = (await res.json()) as any;
    if (!res.ok || !data.success) {
      return {
        success: false,
        error: data.error || "Invalid token. Please check your BotFather token.",
      };
    }

    return {
      success: true,
      botId: data.botId,
      username: data.username,
      firstName: data.firstName,
    };
  } catch (err: any) {
    gatewayLogger.error(`Failed to verify Telegram token via Bot Gateway`, err);
    return {
      success: false,
      error: err.message,
    };
  }
}

/**
 * Disconnects and purges an active WhatsApp session from Bot Gateway.
 */
export async function disconnectWhatsappSession(sessionId: string): Promise<{
  success: boolean;
  message?: string;
  error?: string;
}> {
  try {
    const res = await fetch(`${env.BOT_INTERNAL_URL}/whatsapp/session/stop/${sessionId}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-secret": env.INTERNAL_API_SECRET,
      },
    });

    const data = (await res.json()) as any;
    if (!res.ok) {
      return {
        success: false,
        error: data.error || `HTTP ${res.status}`,
      };
    }

    return {
      success: true,
      message: data.message,
    };
  } catch (err: any) {
    gatewayLogger.error(`Failed to disconnect WhatsApp session via Bot Gateway`, err);
    return {
      success: false,
      error: err.message,
    };
  }
}

/**
 * Stops an active Telegram bot from Bot Gateway.
 */
export async function stopTelegramBot(botId: string): Promise<{
  success: boolean;
  message?: string;
  error?: string;
}> {
  try {
    const res = await fetch(`${env.BOT_INTERNAL_URL}/telegram/stop/${botId}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-secret": env.INTERNAL_API_SECRET,
      },
    });

    const data = (await res.json()) as any;
    if (!res.ok) {
      return {
        success: false,
        error: data.error || `HTTP ${res.status}`,
      };
    }

    return {
      success: true,
      message: data.message,
    };
  } catch (err: any) {
    gatewayLogger.error(`Failed to stop Telegram bot via Bot Gateway`, err);
    return {
      success: false,
      error: err.message,
    };
  }
}

/**
 * Checks whether a Telegram bot instance is actively registered in Bot Gateway's runtime pool.
 */
export async function checkTelegramBotRuntime(botId: string): Promise<{
  active: boolean;
  mode?: string;
  error?: string;
}> {
  try {
    const res = await fetch(`${env.BOT_INTERNAL_URL}/telegram/status/${encodeURIComponent(botId)}`, {
      method: "GET",
      headers: {
        "x-internal-secret": env.INTERNAL_API_SECRET,
      },
      signal: AbortSignal.timeout(3000),
    });

    if (!res.ok) {
      return { active: false, error: `HTTP ${res.status}` };
    }

    const data = (await res.json()) as any;
    return {
      active: Boolean(data.active),
      mode: data.mode,
    };
  } catch (err: any) {
    return {
      active: false,
      error: err.message,
    };
  }
}

/**
 * Fetches all live participating WhatsApp groups for an active owner session from the Bot Gateway.
 */
export async function getWhatsappGroups(sessionId: string): Promise<WhatsappGroupsResult> {
  try {
    const res = await fetch(`${env.BOT_INTERNAL_URL}/whatsapp/groups/${encodeURIComponent(sessionId)}`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "x-internal-secret": env.INTERNAL_API_SECRET,
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      return {
        sessionId,
        connected: false,
        status: "close",
        groups: [],
        error: `HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as any;
    return {
      sessionId: data.sessionId || sessionId,
      connected: Boolean(data.connected),
      status: data.status || "close",
      groups: Array.isArray(data.groups) ? data.groups : [],
    };
  } catch (err: any) {
    gatewayLogger.warn(`Failed to fetch WhatsApp groups from Bot Gateway: ${err.message}`);
    return {
      sessionId,
      connected: false,
      status: "close",
      groups: [],
      error: err.message,
    };
  }
}


