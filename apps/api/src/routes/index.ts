import { Elysia } from "elysia";
import { noCacheHeadersPlugin } from "../middleware/no-cache-headers.plugin";
import { authRoutes } from "./auth";
import { ownerRoutes } from "./owner";
import { adminRoutes } from "./admin";
import { chatRoutes } from "./chat";
import { botRoutes } from "./bot";
import { internalRoutes } from "./internal";
import { billingRoutes } from "../modules/billing";
import { mcpPublicRoutes } from "../modules/mcp-server";

export * from "./auth";
export * from "./owner";
export * from "./admin";
export * from "./chat";
export * from "./bot";
export * from "./internal";

/**
 * Aggregated API Routes Plugin
 */
export const apiRoutes = new Elysia({ prefix: "/api" })
  .use(noCacheHeadersPlugin)
  .group("/auth", (app) => app.use(authRoutes))
  .group("/owner", (app) => app.use(ownerRoutes))
  .group("/admin", (app) => app.use(adminRoutes))
  .group("/chat", (app) => app.use(chatRoutes))
  .group("/bot", (app) => app.use(botRoutes))
  .group("/billing", (app) => app.use(billingRoutes))
  .use(mcpPublicRoutes)
  .use(internalRoutes);
