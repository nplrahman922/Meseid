import { whatsappLogger } from '../../logs';
import type { WhatsAppSessionEntry } from './session.types';

export interface WatchdogScanDeps {
  isShuttingDown: () => boolean;
  isReconnecting: (sessionId: string) => boolean;
  onTriggerReconnect: (entry: WhatsAppSessionEntry) => void;
}

/**
 * Watchdog berkala untuk membangunkan sesi terdaftar (`isRegistered === true`)
 * yang terjebak dalam status `'close'` tanpa timer reconnect aktif.
 */
export class SessionWatchdog {
  private timer: NodeJS.Timeout | null = null;

  static scanEntries(
    entries: Iterable<WhatsAppSessionEntry>,
    deps: WatchdogScanDeps
  ): string[] {
    if (deps.isShuttingDown()) return [];

    const triggered: string[] = [];
    for (const entry of entries) {
      const isZombieClose =
        entry.isRegistered === true &&
        entry.status === 'close' &&
        !entry.isDestroyed &&
        !entry.reconnectTimer &&
        !deps.isReconnecting(entry.sessionId);

      if (!isZombieClose) continue;

      whatsappLogger.info(
        `Watchdog mendeteksi sesi terdaftar '${entry.sessionId}' macet di status close tanpa timer; memicu reconnect...`,
        { action: 'watchdog_revive_session', sessionId: entry.sessionId }
      );
      triggered.push(entry.sessionId);
      deps.onTriggerReconnect(entry);
    }
    return triggered;
  }

  start(
    getEntries: () => Iterable<WhatsAppSessionEntry>,
    deps: WatchdogScanDeps,
    intervalMs = 60_000
  ): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      SessionWatchdog.scanEntries(getEntries(), deps);
    }, intervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
