import type { RealtimeInvalidationEvent } from "../realtime.types";
import { subscribeRealtimeChannel } from "../bus/realtime-event.bus";

const HEARTBEAT_INTERVAL_MS = 25_000;
const encoder = new TextEncoder();

function formatSseEvent(eventName: string, payload: Record<string, unknown>): Uint8Array {
  return encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
}

function formatSseComment(comment: string): Uint8Array {
  return encoder.encode(`: ${comment}\n\n`);
}

/**
 * Membangun HTTP Response Server-Sent Events (SSE) non-buffered dengan heartbeat 25 detik
 * dan pembersihan listener otomatis saat koneksi klien terputus.
 */
export function createRealtimeSseResponse(params: {
  channelKey: string;
  scope: "owner" | "admin";
  signal?: AbortSignal;
}): Response {
  const { channelKey, scope, signal } = params;
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;

      const safeEnqueue = (chunk: Uint8Array) => {
        if (closed) return;
        try {
          controller.enqueue(chunk);
        } catch {
          doCleanup();
        }
      };

      const onEvent = (evt: RealtimeInvalidationEvent) => {
        safeEnqueue(
          formatSseEvent("invalidate", {
            scope: evt.scope,
            domains: evt.domains,
            reason: evt.reason,
            ts: evt.ts,
          })
        );
      };

      const unsubscribe = subscribeRealtimeChannel(channelKey, onEvent);
      if (!unsubscribe) {
        safeEnqueue(
          formatSseEvent("rejected", {
            scope,
            reason: "connection_limit_reached",
            ts: Date.now(),
          })
        );
        try {
          controller.close();
        } catch {
          // ignore
        }
        return;
      }

      const heartbeatTimer = setInterval(() => {
        safeEnqueue(formatSseComment("ping"));
      }, HEARTBEAT_INTERVAL_MS);

      const onAbort = () => {
        doCleanup();
      };

      const doCleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeatTimer);
        signal?.removeEventListener("abort", onAbort);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // stream already closed
        }
      };

      cleanup = doCleanup;

      if (signal) {
        if (signal.aborted) {
          doCleanup();
          return;
        }
        signal.addEventListener("abort", onAbort, { once: true });
      }

      safeEnqueue(
        formatSseEvent("connected", {
          scope,
          ts: Date.now(),
        })
      );
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      Pragma: "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
