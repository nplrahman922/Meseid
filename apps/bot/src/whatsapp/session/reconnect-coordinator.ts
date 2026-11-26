import { whatsappLogger } from '../../logs';
import type { WhatsAppSessionEntry } from './session.types';

export type DisconnectAction =
  | 'halt_conflict'
  | 'logged_out'
  | 'immediate_reconnect'
  | 'hold_qr'
  | 'slow_backoff_reconnect'
  | 'backoff_reconnect';

export interface DisconnectClassification {
  action: DisconnectAction;
  statusCode?: number;
  reasonText: string;
}

/**
 * Mengklasifikasikan tindakan reconnect secara deterministik berdasarkan kredensial terdaftar (`isRegistered`)
 * dan kode disconnect dari server WhatsApp. Sesi yang sudah paired (`isRegistered`) TIDAK boleh
 * tertahan di mode QR hanya karena berstatus sementara `'connecting'` saat reconnect.
 */
export function classifyDisconnectDecision(
  entry: Pick<WhatsAppSessionEntry, 'status' | 'isRegistered' | 'phoneNumber' | 'sock'>,
  statusCode: number | undefined,
  disconnectReason: Record<string, number> | undefined
): DisconnectClassification {
  if (entry.status === 'conflict') {
    return { action: 'halt_conflict', statusCode, reasonText: 'conflict' };
  }

  const isLoggedOut =
    statusCode === disconnectReason?.loggedOut || statusCode === 401 || statusCode === 403;
  if (isLoggedOut) {
    return {
      action: 'logged_out',
      statusCode,
      reasonText: `Sesi WhatsApp telah logout permanen (${statusCode || 401}).`,
    };
  }

  const isRestartRequired =
    statusCode === disconnectReason?.restartRequired || statusCode === 515;
  if (isRestartRequired) {
    return {
      action: 'immediate_reconnect',
      statusCode,
      reasonText: 'restartRequired (515)',
    };
  }

  const registered = Boolean(entry.isRegistered || entry.phoneNumber || entry.sock?.user?.id);
  if (!registered) {
    return {
      action: 'hold_qr',
      statusCode,
      reasonText: `Mode QR ditutup (${statusCode || 'manual/timeout'})`,
    };
  }

  const isReplaced = statusCode === disconnectReason?.connectionReplaced || statusCode === 440;
  if (isReplaced) {
    return {
      action: 'slow_backoff_reconnect',
      statusCode,
      reasonText: `Stream replaced / conflict (440)`,
    };
  }

  return {
    action: 'backoff_reconnect',
    statusCode,
    reasonText: `Koneksi terputus (${statusCode || 'Unknown'}). Menjadwalkan auto-reconnect...`,
  };
}

/**
 * Menghitung jeda reconnect dengan exponential backoff, jitter acak, dan fallback slow-watchdog 5 menit.
 */
export function computeReconnectDelayMs(
  action: 'immediate_reconnect' | 'slow_backoff_reconnect' | 'backoff_reconnect',
  attempts: number,
  randomFn: () => number = Math.random
): number {
  if (action === 'immediate_reconnect') return 500;

  const jitter = 0.8 + randomFn() * 0.4; // +/- 20%
  if (action === 'slow_backoff_reconnect') {
    const base = Math.min(300_000, 30_000 * Math.pow(2, Math.min(attempts, 3)));
    return Math.round(base * jitter);
  }

  if (attempts >= 10) {
    return 300_000; // Mode slow watchdog tiap 5 menit saat gangguan panjang
  }

  const base = Math.min(60_000, 3_000 * Math.pow(2, Math.min(attempts, 5)));
  return Math.round(base * jitter);
}

/**
 * Mengoordinasikan penjadwalan & eksekusi reconnect dengan single-flight mutex per sessionId.
 */
export class ReconnectCoordinator {
  private reconnectingPromises = new Map<string, Promise<void>>();

  isReconnecting(sessionId: string): boolean {
    return this.reconnectingPromises.has(sessionId);
  }

  schedule(
    entry: WhatsAppSessionEntry,
    action: 'immediate_reconnect' | 'slow_backoff_reconnect' | 'backoff_reconnect',
    options: {
      isShuttingDown: () => boolean;
      onReconnect: (sessionId: string) => Promise<void>;
      onError?: (sessionId: string, err: any) => void;
      delayOverrideMs?: number;
    }
  ): number | null {
    if (options.isShuttingDown() || entry.isDestroyed) return null;

    const delayMs =
      options.delayOverrideMs ?? computeReconnectDelayMs(action, entry.reconnectAttempts);
    entry.reconnectAttempts++;

    if (entry.reconnectTimer) {
      clearTimeout(entry.reconnectTimer);
    }

    entry.reconnectTimer = setTimeout(() => {
      entry.reconnectTimer = undefined;
      if (entry.isDestroyed || options.isShuttingDown()) return;
      this.executeSingleFlight(
        entry.sessionId,
        () => options.onReconnect(entry.sessionId),
        () => {
          if (!entry.isDestroyed && !options.isShuttingDown()) {
            this.schedule(entry, action === 'immediate_reconnect' ? 'backoff_reconnect' : action, options);
          }
        }
      ).catch((err) => {
        options.onError?.(entry.sessionId, err);
      });
    }, delayMs);

    return delayMs;
  }

  async executeSingleFlight(
    sessionId: string,
    runner: () => Promise<void>,
    onFailureRetry?: () => void
  ): Promise<void> {
    const existing = this.reconnectingPromises.get(sessionId);
    if (existing) {
      return existing;
    }

    const promise = (async () => {
      try {
        await runner();
      } catch (err: any) {
        whatsappLogger.warn(`Percobaan reconnect sesi '${sessionId}' gagal: ${err.message}`);
        onFailureRetry?.();
        throw err;
      } finally {
        this.reconnectingPromises.delete(sessionId);
      }
    })();

    this.reconnectingPromises.set(sessionId, promise);
    return promise;
  }
}
