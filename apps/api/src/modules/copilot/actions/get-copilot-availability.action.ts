import type { Tx } from "../../../db/client";
import { getOwnerSubscriptionTierAction } from "../../owner/personalisasi/presets/actions/get-owner-subscription-tier.action";
import type { CopilotAvailabilityStatus } from "../copilot.types";

/**
 * Mengecek ketersediaan Copilot Sidebar bagi owner yang login:
 * - Wajib akun Paket Pro aktif (lockReason = 'PRO_REQUIRED' bila bukan Pro)
 * - Status global aktif dari copilot_platform_config
 * - Ketersediaan model utama & sisa kuota harian Pro
 */
export async function getCopilotAvailabilityAction(
  tx: Tx,
  ownerId: string
): Promise<CopilotAvailabilityStatus> {
  const sub = await getOwnerSubscriptionTierAction(tx, ownerId);
  const isPro = Boolean(sub.is_pro);

  const [cfg] = await tx<any[]>`
    SELECT is_enabled, primary_provider_id, primary_model_id, pro_daily_message_limit
    FROM copilot_platform_config
    WHERE id = 1
    LIMIT 1;
  `;

  const isEnabled = cfg ? Boolean(cfg.is_enabled) : true;
  const modelLabel = cfg?.primary_model_id ? String(cfg.primary_model_id) : null;
  const isConfigured = Boolean(cfg?.primary_provider_id && modelLabel);
  const dailyLimit = Number(cfg?.pro_daily_message_limit ?? 200);

  let dailyUsed = 0;
  if (isPro) {
    const [usage] = await tx<{ cnt: number }[]>`
      SELECT count(*)::int AS cnt
      FROM copilot_messages
      WHERE owner_id = ${ownerId}::uuid
        AND role = 'user'
        AND created_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
    `;
    dailyUsed = Number(usage?.cnt ?? 0);
  }

  let lockReason: CopilotAvailabilityStatus["lockReason"] = null;
  if (!isPro) {
    lockReason = "PRO_REQUIRED";
  } else if (!isEnabled) {
    lockReason = "DISABLED_BY_ADMIN";
  } else if (!isConfigured) {
    lockReason = "MODEL_NOT_CONFIGURED";
  }

  return {
    isPro,
    isEnabled,
    isConfigured,
    locked: lockReason !== null,
    lockReason,
    modelLabel,
    dailyLimit,
    dailyUsed,
    dailyRemaining: Math.max(0, dailyLimit - dailyUsed),
  };
}
