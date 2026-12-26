import type { OwnerRealtimeDomain } from "../realtime.types";
import { publishRealtimeChannelEvent } from "../bus/realtime-event.bus";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Mempublikasikan sinyal invalidasi real-time ke dashboard Owner tertentu.
 * Fail-closed jika ownerId kosong/tidak valid dan non-blocking (tidak pernah throw).
 */
export function publishOwnerRealtimeEvent(
  ownerId: string | null | undefined,
  domains: OwnerRealtimeDomain[],
  reason?: string,
  options?: { immediate?: boolean }
): void {
  try {
    const cleanId = typeof ownerId === "string" ? ownerId.trim() : "";
    if (!cleanId || cleanId === "default" || !UUID_RE.test(cleanId)) {
      return;
    }
    if (!Array.isArray(domains) || domains.length === 0) {
      return;
    }

    publishRealtimeChannelEvent({
      channelKey: `owner:${cleanId}`,
      scope: "owner",
      domains,
      reason,
      immediate: options?.immediate,
    });
  } catch {
    // Fire-and-forget: kegagalan sinyal real-time tidak boleh mengganggu operasi bisnis
  }
}
