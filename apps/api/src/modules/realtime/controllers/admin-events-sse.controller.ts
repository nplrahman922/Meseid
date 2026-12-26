import { createRealtimeSseResponse } from "../helpers/sse-stream.helper";

/**
 * Controller untuk GET /api/admin/events
 * Membuka stream SSE operasional khusus Administrator (Zero-PII metadata signals).
 */
export function adminEventsSseController({
  request,
}: {
  request: Request;
}) {
  return createRealtimeSseResponse({
    channelKey: "admin",
    scope: "admin",
    signal: request.signal,
  });
}
