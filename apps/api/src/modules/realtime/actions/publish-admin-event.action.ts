import type { AdminRealtimeDomain } from "../realtime.types";
import { publishRealtimeChannelEvent } from "../bus/realtime-event.bus";

/**
 * Mempublikasikan sinyal invalidasi real-time ke seluruh sesi Panel Admin aktif.
 * Non-blocking (fire-and-forget) dan strictly Zero-PII.
 */
export function publishAdminRealtimeEvent(
  domains: AdminRealtimeDomain[],
  reason?: string,
  options?: { immediate?: boolean }
): void {
  try {
    if (!Array.isArray(domains) || domains.length === 0) {
      return;
    }

    publishRealtimeChannelEvent({
      channelKey: "admin",
      scope: "admin",
      domains,
      reason,
      immediate: options?.immediate,
    });
  } catch {
    // Fire-and-forget
  }
}
