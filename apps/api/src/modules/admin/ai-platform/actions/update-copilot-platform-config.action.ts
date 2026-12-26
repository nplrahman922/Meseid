import type { Tx } from "../../../../db/client";
import { isValidUuid } from "../../actions/get-admin-owner-detail.action";
import type {
  AdminCopilotPlatformConfig,
  UpdateCopilotPlatformConfigInput,
} from "../copilot-config.types";
import { getCopilotPlatformConfigAction } from "./get-copilot-platform-config.action";

function normalizeNullableUuid(value: string | null | undefined, label: string): string | null {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  const clean = String(value).trim();
  if (!isValidUuid(clean)) {
    throw new Error(`${label} tidak valid.`);
  }
  return clean;
}

function clampInt(val: number | undefined, fallback: number, min: number, max: number): number {
  if (typeof val !== "number" || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

/**
 * Memperbarui konfigurasi global Meseid AI Copilot (Pro-only) pada tabel copilot_platform_config.
 */
export async function updateCopilotPlatformConfigAction(
  tx: Tx,
  input: UpdateCopilotPlatformConfigInput,
  adminUserId?: string
): Promise<AdminCopilotPlatformConfig> {
  const current = await getCopilotPlatformConfigAction(tx);

  const primaryProviderId =
    input.primaryProviderId !== undefined
      ? normalizeNullableUuid(input.primaryProviderId, "Provider utama Copilot")
      : current.primaryProviderId;
  const fallbackProviderId =
    input.fallbackProviderId !== undefined
      ? normalizeNullableUuid(input.fallbackProviderId, "Provider fallback Copilot")
      : current.fallbackProviderId;

  const primaryModelId =
    input.primaryModelId !== undefined
      ? input.primaryModelId?.trim() || null
      : current.primaryModelId;
  const fallbackModelId =
    input.fallbackModelId !== undefined
      ? input.fallbackModelId?.trim() || null
      : current.fallbackModelId;

  const isEnabled =
    input.isEnabled !== undefined ? Boolean(input.isEnabled) : current.isEnabled;
  const proDailyMessageLimit = clampInt(
    input.proDailyMessageLimit,
    current.proDailyMessageLimit,
    1,
    10000
  );
  const maxToolIterations = clampInt(input.maxToolIterations, current.maxToolIterations, 1, 8);
  const maxOutputTokens = clampInt(input.maxOutputTokens, current.maxOutputTokens, 256, 8192);
  const proposalTtlMinutes = clampInt(input.proposalTtlMinutes, current.proposalTtlMinutes, 1, 120);
  const rawTemp = typeof input.temperature === "number" ? input.temperature : current.temperature;
  const temperature = Math.max(0, Math.min(1.5, Number(rawTemp.toFixed(2))));
  const updatedBy = adminUserId && isValidUuid(adminUserId) ? adminUserId : null;

  await tx`
    INSERT INTO copilot_platform_config (
      id, is_enabled, primary_provider_id, primary_model_id,
      fallback_provider_id, fallback_model_id,
      pro_daily_message_limit, max_tool_iterations, max_output_tokens,
      temperature, proposal_ttl_minutes, updated_by
    )
    VALUES (
      1, ${isEnabled}, ${primaryProviderId}, ${primaryModelId},
      ${fallbackProviderId}, ${fallbackModelId},
      ${proDailyMessageLimit}, ${maxToolIterations}, ${maxOutputTokens},
      ${temperature}, ${proposalTtlMinutes}, ${updatedBy}
    )
    ON CONFLICT (id) DO UPDATE SET
      is_enabled = EXCLUDED.is_enabled,
      primary_provider_id = EXCLUDED.primary_provider_id,
      primary_model_id = EXCLUDED.primary_model_id,
      fallback_provider_id = EXCLUDED.fallback_provider_id,
      fallback_model_id = EXCLUDED.fallback_model_id,
      pro_daily_message_limit = EXCLUDED.pro_daily_message_limit,
      max_tool_iterations = EXCLUDED.max_tool_iterations,
      max_output_tokens = EXCLUDED.max_output_tokens,
      temperature = EXCLUDED.temperature,
      proposal_ttl_minutes = EXCLUDED.proposal_ttl_minutes,
      updated_by = EXCLUDED.updated_by,
      updated_at = now();
  `;

  return await getCopilotPlatformConfigAction(tx);
}
