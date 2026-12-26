import type { AuthenticatedOwner } from "../../../middleware/auth";
import { createRealtimeSseResponse } from "../helpers/sse-stream.helper";

/**
 * Controller untuk GET /api/owner/events
 * Membuka stream SSE terisolasi penuh pada tenant `owner.id`.
 */
export function ownerEventsSseController({
  owner,
  request,
  set,
}: {
  owner: AuthenticatedOwner;
  request: Request;
  set: { status?: number | string };
}) {
  if (!owner?.id || owner.id === "default") {
    set.status = 401;
    return {
      error: "UNAUTHORIZED",
      message: "Identitas tenant tidak valid untuk koneksi real-time.",
    };
  }

  return createRealtimeSseResponse({
    channelKey: `owner:${owner.id}`,
    scope: "owner",
    signal: request.signal,
  });
}
