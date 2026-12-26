export interface AdminCopilotPlatformConfig {
  isEnabled: boolean;
  accessPolicy: "pro_only";
  primaryProviderId: string | null;
  primaryProviderName: string | null;
  primaryModelId: string | null;
  fallbackProviderId: string | null;
  fallbackProviderName: string | null;
  fallbackModelId: string | null;
  proDailyMessageLimit: number;
  maxToolIterations: number;
  maxOutputTokens: number;
  temperature: number;
  proposalTtlMinutes: number;
  lastToolTestAt: string | null;
  lastToolTestStatus: "passed" | "failed" | null;
  lastToolTestLatencyMs: number | null;
  lastToolTestError: string | null;
  updatedAt: string;
}

export interface UpdateCopilotPlatformConfigInput {
  isEnabled?: boolean;
  primaryProviderId?: string | null;
  primaryModelId?: string | null;
  fallbackProviderId?: string | null;
  fallbackModelId?: string | null;
  proDailyMessageLimit?: number;
  maxToolIterations?: number;
  maxOutputTokens?: number;
  temperature?: number;
  proposalTtlMinutes?: number;
}

export interface CopilotToolSandboxTestResult {
  status: "passed" | "failed";
  mode: "native_tool_call" | "json_fallback" | "none";
  latencyMs: number;
  modelUsed: string;
  toolNameDetected: string | null;
  leakedOwnerId: boolean;
  error: string | null;
}
