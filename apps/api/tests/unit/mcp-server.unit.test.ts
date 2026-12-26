import fs from "node:fs";
import path from "node:path";
import { describe, expect, test, beforeEach } from "bun:test";
import {
  checkMcpTokenRateLimit,
  McpAuthError,
  resetMcpRateLimitsForTests,
} from "../../src/modules/mcp-server/actions/authenticate-mcp-token.action";
import { hashMcpToken } from "../../src/modules/mcp-server/actions/create-mcp-token.action";
import { handleMcpJsonRpcRequest } from "../../src/modules/mcp-server/protocol/mcp-jsonrpc.router";
import { mcpStreamableHttpController } from "../../src/modules/mcp-server/controllers/mcp-endpoint.controller";
import {
  createOwnerMcpTokenController,
  listOwnerMcpAuditController,
  listOwnerMcpTokensController,
  revokeOwnerMcpTokenController,
} from "../../src/modules/mcp-server/controllers/mcp-tokens.controller";
import type { AuthenticatedMcpTokenContext } from "../../src/modules/mcp-server/mcp-server.types";

function makeAuthCtx(overrides?: Partial<AuthenticatedMcpTokenContext>): AuthenticatedMcpTokenContext {
  return {
    tokenId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    tokenName: "Claude Code Laptop",
    executionMode: "direct_with_undo",
    allowSensitiveActions: false,
    allowedDomains: ["kb", "persona", "jam-operasional", "kanal"],
    owner: {
      id: "11111111-1111-4111-8111-111111111111",
      userId: "22222222-2222-4222-8222-222222222222",
      businessName: "Bisnis Meseid ID",
      businessType: "saas",
      timezone: "Asia/Makassar",
      status: "active",
    },
    ...overrides,
  };
}

function collectTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectTsFiles(full));
    else if (entry.name.endsWith(".ts")) out.push(full);
  }
  return out;
}

describe("Meseid Remote MCP Server (Streamable HTTP + Security)", () => {
  beforeEach(() => {
    resetMcpRateLimitsForTests();
  });

  test("all mcp-server source files strictly obey < 400 lines limit", () => {
    const dir = path.resolve(__dirname, "../../src/modules/mcp-server");
    const files = collectTsFiles(dir);
    expect(files.length).toBeGreaterThanOrEqual(10);
    for (const file of files) {
      const lines = fs.readFileSync(file, "utf-8").split(/\r?\n/).length;
      expect(lines).toBeLessThanOrEqual(400);
    }
  });

  test("handles initialize, ping, notifications/initialized, and filtered tools/list cleanly", async () => {
    const auth = makeAuthCtx({ allowedDomains: ["kb", "persona"] });

    const initRes = await handleMcpJsonRpcRequest(auth, {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-03-26" },
    });
    expect(initRes?.result?.serverInfo?.name).toBe("meseid-mcp-server");
    expect(initRes?.result?.capabilities?.tools).toBeDefined();
    expect(initRes?.result?.capabilities?.resources).toBeDefined();

    const notifRes = await handleMcpJsonRpcRequest(auth, {
      jsonrpc: "2.0",
      method: "notifications/initialized",
    });
    expect(notifRes).toBeNull();

    const pingRes = await handleMcpJsonRpcRequest(auth, {
      jsonrpc: "2.0",
      id: 2,
      method: "ping",
    });
    expect(pingRes?.result?.status).toBe("ok");

    const toolsRes = await handleMcpJsonRpcRequest(auth, {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/list",
    });
    const tools: Array<{ name: string; inputSchema: any }> = toolsRes?.result?.tools || [];
    expect(tools.length).toBeGreaterThanOrEqual(9);
    // Domain filtering: kanal tools must NOT appear when allowedDomains is ['kb', 'persona']
    expect(tools.some((t) => t.name === "kanal_upsert_access_rule")).toBe(false);
    expect(tools.some((t) => t.name === "kb_create_entry")).toBe(true);
    expect(tools.some((t) => t.name === "ai_model_list_available")).toBe(true);

    // Security: zero owner_id / user_id in inputSchema, zero Level 3 destructive tools
    for (const t of tools) {
      const props = t.inputSchema?.properties || {};
      expect("owner_id" in props).toBe(false);
      expect("ownerId" in props).toBe(false);
      expect("user_id" in props).toBe(false);
      expect(t.name).not.toMatch(/delete_account|disconnect|billing|midtrans|subscription/i);
    }
  });

  test("resources/list respects token allowedDomains scope", async () => {
    const resKbOnly = await handleMcpJsonRpcRequest(
      makeAuthCtx({ allowedDomains: ["kb"] }),
      { jsonrpc: "2.0", id: 4, method: "resources/list" }
    );
    const uris = (resKbOnly?.result?.resources || []).map((r: any) => r.uri);
    expect(uris).toContain("meseid://business/overview");
    expect(uris).toContain("meseid://kb/entries");
    expect(uris).not.toContain("meseid://moderation/config");
  });

  test("hashMcpToken is deterministic SHA-256 and rate limit blocks > 60 req/min", () => {
    const h1 = hashMcpToken("msd_mcp_12345678_secret");
    const h2 = hashMcpToken("msd_mcp_12345678_secret");
    expect(h1).toBe(h2);
    expect(h1.length).toBe(64);

    const now = Date.now();
    for (let i = 0; i < 60; i++) {
      checkMcpTokenRateLimit("tok-1", now + i);
    }
    let rateErr: McpAuthError | null = null;
    try {
      checkMcpTokenRateLimit("tok-1", now + 61);
    } catch (e: any) {
      rateErr = e;
    }
    expect(rateErr).toBeInstanceOf(McpAuthError);
    expect(rateErr?.httpStatus).toBe(429);
    expect(rateErr?.code).toBe("MCP_RATE_LIMITED");
  });

  test("public POST /api/mcp rejects missing or malformed Bearer token with HTTP 401", async () => {
    const set: { status?: number | string; headers?: Record<string, string | number> } = { headers: {} };
    const res: any = await mcpStreamableHttpController({
      body: { jsonrpc: "2.0", id: 1, method: "ping" },
      headers: {},
      set,
    });
    expect(set.status).toBe(401);
    expect(res.error?.code).toBe(-32001);
  });

  test("Free owner is blocked with HTTP 403 PRO_REQUIRED across all owner MCP management controllers", async () => {
    const makeFreeCtx = () => {
      const set: { status?: number | string } = {};
      const fakeTx = (async () => [{ plan_name: "gratis", status: "active" }]) as any;
      return {
        owner: {
          id: "11111111-1111-4111-8111-111111111111",
          userId: "22222222-2222-4222-8222-222222222222",
          businessName: "Toko Gratis",
          businessType: "toko",
          timezone: "Asia/Jakarta",
          status: "active",
        },
        user: {
          id: "22222222-2222-4222-8222-222222222222",
          email: "gratis@example.com",
          role: "owner" as const,
          status: "active",
        },
        runOwnerTx: async <T>(fn: (tx: any) => Promise<T>) => fn(fakeTx),
        set,
      };
    };

    const c1 = makeFreeCtx();
    const r1: any = await listOwnerMcpTokensController(c1);
    expect(c1.set.status).toBe(403);
    expect(r1.code).toBe("PRO_REQUIRED");

    const c2 = makeFreeCtx();
    const r2: any = await createOwnerMcpTokenController({ ...c2, body: { name: "Test" } });
    expect(c2.set.status).toBe(403);
    expect(r2.code).toBe("PRO_REQUIRED");

    const c3 = makeFreeCtx();
    const r3: any = await revokeOwnerMcpTokenController({ ...c3, params: { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" } });
    expect(c3.set.status).toBe(403);
    expect(r3.code).toBe("PRO_REQUIRED");

    const c4 = makeFreeCtx();
    const r4: any = await listOwnerMcpAuditController({ ...c4, query: {} });
    expect(c4.set.status).toBe(403);
    expect(r4.code).toBe("PRO_REQUIRED");
  });
});
