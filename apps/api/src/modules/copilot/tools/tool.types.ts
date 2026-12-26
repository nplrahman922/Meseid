import type { Tx } from "../../../db/client";
import type { OwnerRealtimeDomain } from "../../realtime";
import type { CopilotDiffPreview } from "../copilot.types";

export interface CopilotToolRuntimeContext {
  ownerId: string;
  userId: string;
  businessName: string;
  businessType: string;
  timezone: string;
  tx: Tx;
}

export interface StagedMutationResult {
  targetDomain: OwnerRealtimeDomain;
  operationKind: "create" | "update" | "delete";
  summaryTitle: string;
  diffPreview: CopilotDiffPreview;
  sanitizedArgs: Record<string, any>;
  beforeSnapshot: Record<string, any> | null;
}

export interface AppliedMutationResult {
  afterSnapshot: Record<string, any> | null;
  detailMessage: string;
}

export interface CopilotToolDefinition {
  name: string;
  tier: "read" | "write";
  targetDomain: OwnerRealtimeDomain;
  traceLabel: string;
  description: string;
  parameters: Record<string, any>;
  executeRead?: (
    ctx: CopilotToolRuntimeContext,
    args: Record<string, any>
  ) => Promise<{ summary: string; data: any }>;
  stageMutation?: (
    ctx: CopilotToolRuntimeContext,
    args: Record<string, any>
  ) => Promise<StagedMutationResult>;
  applyMutation?: (
    ctx: CopilotToolRuntimeContext,
    args: Record<string, any>,
    beforeSnapshot: Record<string, any> | null
  ) => Promise<AppliedMutationResult>;
  revertMutation?: (
    ctx: CopilotToolRuntimeContext,
    beforeSnapshot: Record<string, any> | null,
    afterSnapshot: Record<string, any> | null
  ) => Promise<{ detailMessage: string }>;
}
