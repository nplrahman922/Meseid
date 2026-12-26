import { Elysia } from "elysia";

/**
 * Plugin Elysia untuk mencegah browser maupun reverse proxy melakukan caching
 * pada respons JSON API dinamis, sambil menghormati header Cache-Control eksplisit
 * yang sudah ditetapkan controller tertentu (mis. media KB private max-age=300).
 */
export const noCacheHeadersPlugin = new Elysia({ name: "noCacheHeadersPlugin" }).onAfterHandle(
  { as: "global" },
  ({ set, response }) => {
    if (response instanceof Response) {
      if (!response.headers.has("cache-control")) {
        response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
        response.headers.set("Pragma", "no-cache");
      }
      return response;
    }

    const headers = set.headers as Record<string, string | number | undefined>;
    const hasExplicitCache = Object.keys(headers).some(
      (key) => key.toLowerCase() === "cache-control" && Boolean(headers[key])
    );

    if (!hasExplicitCache) {
      headers["Cache-Control"] = "no-store, no-cache, must-revalidate";
      headers["Pragma"] = "no-cache";
    }
  }
);
