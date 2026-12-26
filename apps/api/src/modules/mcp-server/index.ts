import { Elysia, t } from "elysia";
import { mcpStreamableHttpController } from "./controllers/mcp-endpoint.controller";
import {
  createOwnerMcpTokenController,
  listOwnerMcpAuditController,
  listOwnerMcpTokensController,
  revokeOwnerMcpTokenController,
} from "./controllers/mcp-tokens.controller";

export * from "./mcp-server.types";

/**
 * Endpoint publik MCP Streamable HTTP: POST /api/mcp
 * Autentikasi dilakukan ketat lewat Bearer Token `msd_mcp_...` (SHA-256 + Pro + RLS).
 */
export const mcpPublicRoutes = new Elysia({ prefix: "/mcp" })
  .get("/", () => ({
    name: "meseid-mcp-server",
    transport: "streamable-http",
    protocolVersion: "2025-03-26",
    endpoint: "/api/mcp",
    auth: "Authorization: Bearer msd_mcp_<token>",
  }))
  .post("/", mcpStreamableHttpController as any);

/**
 * Endpoint manajemen Token MCP & Audit/Undo di bawah /api/owner/mcp/* (memakai requireOwner).
 */
export const ownerMcpRoutes = new Elysia({ prefix: "/mcp" })
  .get("/tokens", listOwnerMcpTokensController as any)
  .post("/tokens", createOwnerMcpTokenController as any, {
    body: t.Object({
      name: t.String({ minLength: 2, maxLength: 64 }),
      executionMode: t.Optional(t.Union([t.Literal("direct_with_undo"), t.Literal("review_first")])),
      allowSensitiveActions: t.Optional(t.Boolean()),
      allowedDomains: t.Optional(t.Array(t.String())),
      expiresInDays: t.Optional(t.Nullable(t.Number())),
    }),
  })
  .delete("/tokens/:id", revokeOwnerMcpTokenController as any, {
    params: t.Object({ id: t.String() }),
  })
  .get("/audit", listOwnerMcpAuditController as any, {
    query: t.Object({
      source: t.Optional(t.String()),
      status: t.Optional(t.String()),
      limit: t.Optional(t.String()),
    }),
  });
