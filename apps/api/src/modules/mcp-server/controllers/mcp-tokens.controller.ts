import type { Tx } from "../../../db/client";
import type { AuthenticatedOwner, AuthenticatedUser } from "../../../middleware/auth";
import { enforceProSubscriptionGuard } from "../../../middleware/require-pro-owner";
import { errorResponse, successResponse, type SetContext } from "../../../logs";
import { PRO_COPILOT_ERROR_MESSAGE } from "../../copilot/copilot.types";
import { createMcpTokenAction } from "../actions/create-mcp-token.action";
import { listMcpTokensAction } from "../actions/list-mcp-tokens.action";
import { revokeMcpTokenAction } from "../actions/revoke-mcp-token.action";
import { listMcpAuditProposalsAction } from "../actions/list-mcp-audit-proposals.action";

export async function listOwnerMcpTokensController(ctx: {
  owner: AuthenticatedOwner;
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: SetContext;
}) {
  const proBlock = await enforceProSubscriptionGuard(ctx, PRO_COPILOT_ERROR_MESSAGE);
  if (proBlock) return proBlock;
  const tokens = await ctx.runOwnerTx((tx) => listMcpTokensAction(tx, ctx.owner.id));
  return successResponse({ tokens });
}

export async function createOwnerMcpTokenController(ctx: {
  owner: AuthenticatedOwner;
  user: AuthenticatedUser;
  body: {
    name: string;
    executionMode?: "direct_with_undo" | "review_first";
    allowSensitiveActions?: boolean;
    allowedDomains?: string[];
    expiresInDays?: number | null;
  };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: SetContext;
}) {
  const proBlock = await enforceProSubscriptionGuard(ctx, PRO_COPILOT_ERROR_MESSAGE);
  if (proBlock) return proBlock;
  try {
    const created = await ctx.runOwnerTx((tx) =>
      createMcpTokenAction(tx, {
        ownerId: ctx.owner.id,
        userId: ctx.user.id,
        name: ctx.body.name,
        executionMode: ctx.body.executionMode,
        allowSensitiveActions: ctx.body.allowSensitiveActions,
        allowedDomains: ctx.body.allowedDomains,
        expiresInDays: ctx.body.expiresInDays,
      })
    );
    return successResponse(
      { token: created.token, plainToken: created.plainToken },
      "Token MCP berhasil dibuat. Simpan token ini sekarang karena tidak akan ditampilkan ulang."
    );
  } catch (err: any) {
    return errorResponse(ctx.set, "MCP_TOKEN_CREATE_FAILED", err?.message || "Gagal membuat token MCP.", 400);
  }
}

export async function revokeOwnerMcpTokenController(ctx: {
  owner: AuthenticatedOwner;
  params: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: SetContext;
}) {
  const proBlock = await enforceProSubscriptionGuard(ctx, PRO_COPILOT_ERROR_MESSAGE);
  if (proBlock) return proBlock;
  const revoked = await ctx.runOwnerTx((tx) => revokeMcpTokenAction(tx, ctx.owner.id, ctx.params.id));
  if (!revoked) {
    return errorResponse(ctx.set, "TOKEN_NOT_FOUND", "Token MCP tidak ditemukan atau sudah dicabut.", 404);
  }
  return successResponse({ revoked: true }, "Token MCP berhasil dicabut.");
}

export async function listOwnerMcpAuditController(ctx: {
  owner: AuthenticatedOwner;
  query: { source?: string; status?: string; limit?: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: SetContext;
}) {
  const proBlock = await enforceProSubscriptionGuard(ctx, PRO_COPILOT_ERROR_MESSAGE);
  if (proBlock) return proBlock;
  const items = await ctx.runOwnerTx((tx) =>
    listMcpAuditProposalsAction(tx, ctx.owner.id, {
      source: ctx.query?.source,
      status: ctx.query?.status,
      limit: ctx.query?.limit ? Number(ctx.query.limit) : 40,
    })
  );
  return successResponse({ items });
}
