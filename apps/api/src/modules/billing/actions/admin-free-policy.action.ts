import type { Tx } from "../../../db/client";
import { BillingError } from "../billing.types";

export interface UpsertFreePolicyInput {
  policyCode: string;
  displayName: string;
  promoLabel?: string | null;
  scopeType?: "global" | "owner";
  ownerId?: string | null;
  dailyCreditUsd?: number;
  weeklyCreditUsd?: number;
  exhaustedBehavior?: "pause_ai" | "deterministic_only";
  isUnlimited?: boolean;
  promoStartsAt?: string | null;
  promoEndsAt?: string | null;
  isActive?: boolean;
  priority?: number;
  notes?: string | null;
}

/**
 * Membaca daftar kebijakan kuota mingguan akun Gratis & promo Unlimited (`free_quota_policies`).
 */
export async function listFreeQuotaPoliciesAction(tx: Tx) {
  return await tx<any[]>`
    SELECT id, policy_code, display_name, promo_label, scope_type, owner_id,
           daily_credit_usd, weekly_credit_usd, reset_weekday, exhausted_behavior, is_unlimited,
           promo_starts_at, promo_ends_at, is_active, priority, notes, created_at, updated_at
    FROM free_quota_policies
    ORDER BY priority DESC, updated_at DESC;
  `;
}

/**
 * Mengubah / membuat kebijakan kuota harian & mingguan akun Gratis (termasuk mode Promo Unlimited).
 * Efek perubahan batas berlaku seketika bagi semua user Free tanpa restart server.
 */
export async function upsertFreeQuotaPolicyAction(
  tx: Tx,
  input: UpsertFreePolicyInput,
  adminId?: string | null
) {
  const code = input.policyCode?.trim();
  if (!code) {
    throw new BillingError(400, "INVALID_POLICY_CODE", "policyCode wajib diisi.");
  }

  const scopeType = input.scopeType || "global";
  if (scopeType === "owner" && !input.ownerId) {
    throw new BillingError(400, "OWNER_REQUIRED", "ownerId wajib diisi jika scopeType = 'owner'.");
  }

  const dailyUsd = Math.max(0, Number(input.dailyCreditUsd ?? 0.01));
  const weeklyUsd = Math.max(0, Number(input.weeklyCreditUsd ?? 0.035));
  const behavior = input.exhaustedBehavior === "deterministic_only" ? "deterministic_only" : "pause_ai";
  const isUnlimited = Boolean(input.isUnlimited);
  const isActive = input.isActive ?? true;
  const priority = Number.isFinite(input.priority) ? Number(input.priority) : (isUnlimited ? 10 : 0);

  const [row] = await tx<any[]>`
    INSERT INTO free_quota_policies (
      policy_code, display_name, promo_label, scope_type, owner_id,
      daily_credit_usd, weekly_credit_usd, exhausted_behavior, is_unlimited, promo_starts_at, promo_ends_at,
      is_active, priority, notes
    )
    VALUES (
      ${code},
      ${input.displayName.trim() || code},
      ${input.promoLabel ?? null},
      ${scopeType},
      ${scopeType === "owner" ? input.ownerId : null}::uuid,
      ${dailyUsd},
      ${weeklyUsd},
      ${behavior},
      ${isUnlimited},
      ${input.promoStartsAt ? new Date(input.promoStartsAt) : null},
      ${input.promoEndsAt ? new Date(input.promoEndsAt) : null},
      ${isActive},
      ${priority},
      ${input.notes ?? null}
    )
    ON CONFLICT (policy_code) DO UPDATE SET
      display_name = EXCLUDED.display_name,
      promo_label = EXCLUDED.promo_label,
      scope_type = EXCLUDED.scope_type,
      owner_id = EXCLUDED.owner_id,
      daily_credit_usd = EXCLUDED.daily_credit_usd,
      weekly_credit_usd = EXCLUDED.weekly_credit_usd,
      exhausted_behavior = EXCLUDED.exhausted_behavior,
      is_unlimited = EXCLUDED.is_unlimited,
      promo_starts_at = EXCLUDED.promo_starts_at,
      promo_ends_at = EXCLUDED.promo_ends_at,
      is_active = EXCLUDED.is_active,
      priority = EXCLUDED.priority,
      notes = EXCLUDED.notes,
      updated_at = now()
    RETURNING *;
  `;

  await tx`
    INSERT INTO admin_audit_log (admin_id, target_owner_id, action, reason, metadata)
    VALUES (
      ${adminId || null}::uuid,
      ${scopeType === "owner" ? input.ownerId : null}::uuid,
      'UPSERT_FREE_QUOTA_POLICY',
      ${`Update free quota policy ${code} (unlimited=${isUnlimited})`},
      ${tx.json({
        policy_code: code,
        scope_type: scopeType,
        daily_credit_usd: dailyUsd,
        weekly_credit_usd: weeklyUsd,
        exhausted_behavior: behavior,
        is_unlimited: isUnlimited,
        is_active: isActive,
      })}
    );
  `;

  return row;
}
