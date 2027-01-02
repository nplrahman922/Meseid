import type { Tx } from "../../../../../db/client";
import { getOwnerSubscriptionTierAction } from "../../presets/actions/get-owner-subscription-tier.action";
import {
  FREE_MAX_SUB_PERSONAS_PER_ROOT,
  PRO_MAX_SUB_PERSONAS_PER_ROOT,
  type ParentPersona,
} from "../sub-persona.types";

export interface SubPersonaQuotaCheckResult {
  allowed: boolean;
  tier: "free" | "pro";
  used: number;
  limit: number;
  message?: string;
}

/**
 * Memeriksa kuota jumlah Sub-Persona per induk (Owner vs Admin Toko) sesuai paket langganan.
 */
export async function checkSubPersonaQuota(
  tx: Tx,
  ownerId: string,
  parentPersona: ParentPersona
): Promise<SubPersonaQuotaCheckResult> {
  const [tierInfo, countRows] = await Promise.all([
    getOwnerSubscriptionTierAction(tx, ownerId),
    tx<{ total: number }[]>`
      SELECT COUNT(*)::int AS total
      FROM sub_personas
      WHERE owner_id = ${ownerId}::uuid
        AND parent_persona = ${parentPersona};
    `,
  ]);

  const tier: "free" | "pro" = tierInfo.is_pro ? "pro" : "free";
  const limit = tierInfo.is_pro ? PRO_MAX_SUB_PERSONAS_PER_ROOT : FREE_MAX_SUB_PERSONAS_PER_ROOT;
  const used = Number(countRows[0]?.total ?? 0);

  if (used >= limit) {
    const rootLabel = parentPersona === "assistant" ? "Induk Owner" : "Induk Admin Toko";
    return {
      allowed: false,
      tier,
      used,
      limit,
      message:
        tier === "free"
          ? `Kuota paket Gratis maksimal ${limit} sub-persona untuk ${rootLabel}. Upgrade ke paket Pro untuk menambah sub-persona lebih banyak.`
          : `Batas maksimal ${limit} sub-persona untuk ${rootLabel} telah tercapai.`,
    };
  }

  return { allowed: true, tier, used, limit };
}
