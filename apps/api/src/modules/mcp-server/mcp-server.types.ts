import type { AuthenticatedOwner } from "../../middleware/auth";
import type { CopilotDiffPreview } from "../copilot/copilot.types";
import type { OwnerRealtimeDomain } from "../realtime";

export type McpExecutionMode = "direct_with_undo" | "review_first";

export type McpAllowedDomain = "kb" | "persona" | "jam-operasional" | "kanal" | "followup";

export const ALL_MCP_DOMAINS: McpAllowedDomain[] = [
  "kb",
  "persona",
  "jam-operasional",
  "kanal",
  "followup",
];

export const MCP_PROTOCOL_VERSION = "2025-03-26";

export interface OwnerMcpTokenSummary {
  id: string;
  name: string;
  tokenPrefix: string;
  executionMode: McpExecutionMode;
  allowSensitiveActions: boolean;
  allowedDomains: McpAllowedDomain[];
  isActive: boolean;
  lastUsedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface CreatedMcpTokenResult {
  token: OwnerMcpTokenSummary;
  plainToken: string;
}

export interface AuthenticatedMcpTokenContext {
  tokenId: string;
  tokenName: string;
  executionMode: McpExecutionMode;
  allowSensitiveActions: boolean;
  allowedDomains: McpAllowedDomain[];
  owner: AuthenticatedOwner;
}

export interface McpAuditProposalItem {
  id: string;
  threadId: string | null;
  messageId: string | null;
  source: "copilot_ui" | "studio_ui" | "mcp_server";
  mcpTokenName: string | null;
  toolName: string;
  targetDomain: OwnerRealtimeDomain;
  operationKind: "create" | "update" | "delete";
  summaryTitle: string;
  diffPreview: CopilotDiffPreview;
  status: "pending" | "applied" | "rejected" | "reverted" | "expired" | "failed";
  errorMessage: string | null;
  expiresAt: string;
  appliedAt: string | null;
  revertedAt: string | null;
  createdAt: string;
}

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: Record<string, any>;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: any;
  error?: {
    code: number;
    message: string;
    data?: any;
  };
}
