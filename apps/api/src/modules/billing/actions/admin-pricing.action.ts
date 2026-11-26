import type { Tx } from "../../../db/client";
import { BillingError } from "../billing.types";

export interface AdminUpdatePlanPriceInput {
  planPriceId: string;
  basePriceUsd?: number;
  monthlyCreditUsd?: number;
  manualPriceIdr?: number | null;
  reason?: string;
}

export interface AdminUpdateTopupPackageInput {
  packageId: string;
  displayName?: string;
  basePriceUsd?: number;
  creditUsdAmount?: number;
  manualPriceIdr?: number | null;
  durationDays?: number;
  isActive?: boolean;
  reason?: string;
}

export async function adminUpdatePlanPriceAction(
  tx: Tx,
  input: AdminUpdatePlanPriceInput,
  adminId?: string | null
) {
  const [existing] = await tx<any[]>`
    SELECT pp.id, pp.plan_id, pp.billing_period, pp.base_price_usd, pp.monthly_credit_usd,
           pp.manual_price_idr, p.name AS plan_name
    FROM plan_prices pp
    JOIN plans p ON p.id = pp.plan_id
    WHERE pp.id = ${input.planPriceId}::uuid
    LIMIT 1;
  `;
  if (!existing) {
    throw new BillingError(404, "PLAN_PRICE_NOT_FOUND", "Konfigurasi harga paket tidak ditemukan.");
  }
  if (existing.plan_name === "gratis") {
    throw new BillingError(400, "FREE_PLAN_IMMUTABLE", "Paket Gratis harus tetap Rp 0 ($0).");
  }

  const nextUsd =
    input.basePriceUsd !== undefined
      ? Math.max(0.5, Math.min(10000, Number(input.basePriceUsd)))
      : Number(existing.base_price_usd);
  const nextCredit =
    input.monthlyCreditUsd !== undefined
      ? Math.max(0, Math.min(1000, Number(input.monthlyCreditUsd)))
      : Number(existing.monthly_credit_usd);

  let nextManualIdr: number | null =
    existing.manual_price_idr !== null ? Number(existing.manual_price_idr) : null;
  if (input.manualPriceIdr === null) {
    nextManualIdr = null;
  } else if (input.manualPriceIdr !== undefined) {
    const parsed = Math.round(Number(input.manualPriceIdr));
    if (!Number.isFinite(parsed) || parsed < 1000) {
      throw new BillingError(400, "INVALID_MANUAL_IDR", "Harga manual IDR minimal Rp 1.000.");
    }
    nextManualIdr = parsed;
  }

  const [updated] = await tx<any[]>`
    UPDATE plan_prices
    SET base_price_usd = ${nextUsd},
        monthly_credit_usd = ${nextCredit},
        manual_price_idr = ${nextManualIdr},
        updated_at = NOW()
    WHERE id = ${input.planPriceId}::uuid
    RETURNING *;
  `;

  if (existing.billing_period === "monthly") {
    await tx`
      UPDATE plans
      SET base_price_usd = ${nextUsd},
          monthly_credit_usd = ${nextCredit},
          updated_at = NOW()
      WHERE id = ${existing.plan_id}::uuid;
    `;
  }

  await tx`
    INSERT INTO admin_audit_log (admin_id, action, reason, metadata)
    VALUES (
      ${adminId || null}::uuid,
      'UPDATE_PLAN_PRICE',
      ${input.reason?.trim() || `Update harga paket ${existing.plan_name} (${existing.billing_period})`},
      ${tx.json({
        plan_price_id: existing.id,
        plan_name: existing.plan_name,
        billing_period: existing.billing_period,
        base_price_usd: nextUsd,
        monthly_credit_usd: nextCredit,
        manual_price_idr: nextManualIdr,
        pricing_mode: nextManualIdr !== null ? "manual" : "auto_fx",
      })}
    );
  `;

  return updated;
}

export async function adminResetPlanPriceAutoAction(
  tx: Tx,
  planPriceId: string,
  adminId?: string | null
) {
  const [updated] = await tx<any[]>`
    UPDATE plan_prices
    SET base_price_usd = COALESCE(default_base_price_usd, base_price_usd),
        monthly_credit_usd = COALESCE(default_monthly_credit_usd, monthly_credit_usd),
        manual_price_idr = NULL,
        updated_at = NOW()
    WHERE id = ${planPriceId}::uuid
    RETURNING *;
  `;
  if (!updated) {
    throw new BillingError(404, "PLAN_PRICE_NOT_FOUND", "Konfigurasi harga paket tidak ditemukan.");
  }

  if (updated.billing_period === "monthly") {
    await tx`
      UPDATE plans
      SET base_price_usd = ${updated.base_price_usd},
          monthly_credit_usd = ${updated.monthly_credit_usd},
          updated_at = NOW()
      WHERE id = ${updated.plan_id}::uuid;
    `;
  }

  await tx`
    INSERT INTO admin_audit_log (admin_id, action, reason, metadata)
    VALUES (
      ${adminId || null}::uuid,
      'RESET_PLAN_PRICE_AUTO',
      'Reset harga paket ke mode otomatis FX Oracle',
      ${tx.json({
        plan_price_id: updated.id,
        billing_period: updated.billing_period,
        base_price_usd: Number(updated.base_price_usd),
        monthly_credit_usd: Number(updated.monthly_credit_usd),
      })}
    );
  `;

  return updated;
}

export async function adminUpdateTopupPackageAction(
  tx: Tx,
  input: AdminUpdateTopupPackageInput,
  adminId?: string | null
) {
  const [existing] = await tx<any[]>`
    SELECT * FROM topup_packages WHERE id = ${input.packageId}::uuid LIMIT 1;
  `;
  if (!existing) {
    throw new BillingError(404, "TOPUP_PACKAGE_NOT_FOUND", "Paket top-up tidak ditemukan.");
  }

  const nextName = input.displayName?.trim() || String(existing.display_name);
  const nextUsd =
    input.basePriceUsd !== undefined
      ? Math.max(0.5, Math.min(10000, Number(input.basePriceUsd)))
      : Number(existing.base_price_usd);
  const nextCredit =
    input.creditUsdAmount !== undefined
      ? Math.max(0.5, Math.min(10000, Number(input.creditUsdAmount)))
      : Number(existing.credit_usd_amount);
  const nextDays =
    input.durationDays !== undefined
      ? Math.max(7, Math.min(730, Math.round(Number(input.durationDays))))
      : Number(existing.duration_days || 90);
  const nextActive = input.isActive !== undefined ? Boolean(input.isActive) : Boolean(existing.is_active);

  let nextManualIdr: number | null =
    existing.manual_price_idr !== null ? Number(existing.manual_price_idr) : null;
  if (input.manualPriceIdr === null) {
    nextManualIdr = null;
  } else if (input.manualPriceIdr !== undefined) {
    const parsed = Math.round(Number(input.manualPriceIdr));
    if (!Number.isFinite(parsed) || parsed < 1000) {
      throw new BillingError(400, "INVALID_MANUAL_IDR", "Harga manual IDR minimal Rp 1.000.");
    }
    nextManualIdr = parsed;
  }

  const [updated] = await tx<any[]>`
    UPDATE topup_packages
    SET display_name = ${nextName},
        base_price_usd = ${nextUsd},
        credit_usd_amount = ${nextCredit},
        manual_price_idr = ${nextManualIdr},
        duration_days = ${nextDays},
        is_active = ${nextActive},
        updated_at = NOW()
    WHERE id = ${input.packageId}::uuid
    RETURNING *;
  `;

  await tx`
    INSERT INTO admin_audit_log (admin_id, action, reason, metadata)
    VALUES (
      ${adminId || null}::uuid,
      'UPDATE_TOPUP_PACKAGE',
      ${input.reason?.trim() || `Update paket top-up ${existing.name}`},
      ${tx.json({
        package_id: existing.id,
        package_code: existing.name,
        base_price_usd: nextUsd,
        credit_usd_amount: nextCredit,
        manual_price_idr: nextManualIdr,
        pricing_mode: nextManualIdr !== null ? "manual" : "auto_fx",
        is_active: nextActive,
      })}
    );
  `;

  return updated;
}

export async function adminResetTopupPackageAutoAction(
  tx: Tx,
  packageId: string,
  adminId?: string | null
) {
  const [updated] = await tx<any[]>`
    UPDATE topup_packages
    SET base_price_usd = COALESCE(default_base_price_usd, base_price_usd),
        credit_usd_amount = COALESCE(default_credit_usd_amount, credit_usd_amount),
        manual_price_idr = NULL,
        is_active = true,
        updated_at = NOW()
    WHERE id = ${packageId}::uuid
    RETURNING *;
  `;
  if (!updated) {
    throw new BillingError(404, "TOPUP_PACKAGE_NOT_FOUND", "Paket top-up tidak ditemukan.");
  }

  await tx`
    INSERT INTO admin_audit_log (admin_id, action, reason, metadata)
    VALUES (
      ${adminId || null}::uuid,
      'RESET_TOPUP_PACKAGE_AUTO',
      ${`Reset paket top-up ${updated.name} ke mode otomatis FX Oracle`},
      ${tx.json({
        package_id: updated.id,
        package_code: updated.name,
        base_price_usd: Number(updated.base_price_usd),
        credit_usd_amount: Number(updated.credit_usd_amount),
      })}
    );
  `;

  return updated;
}

export async function adminResetAllPricingAutoAction(tx: Tx, adminId?: string | null) {
  await tx`
    UPDATE plan_prices
    SET base_price_usd = COALESCE(default_base_price_usd, base_price_usd),
        monthly_credit_usd = COALESCE(default_monthly_credit_usd, monthly_credit_usd),
        manual_price_idr = NULL,
        updated_at = NOW();
  `;
  await tx`
    UPDATE plans p
    SET base_price_usd = pp.base_price_usd,
        monthly_credit_usd = pp.monthly_credit_usd,
        updated_at = NOW()
    FROM plan_prices pp
    WHERE pp.plan_id = p.id AND pp.billing_period = 'monthly';
  `;
  await tx`
    UPDATE topup_packages
    SET base_price_usd = COALESCE(default_base_price_usd, base_price_usd),
        credit_usd_amount = COALESCE(default_credit_usd_amount, credit_usd_amount),
        manual_price_idr = NULL,
        is_active = true,
        updated_at = NOW()
    WHERE base_price_usd > 0;
  `;

  await tx`
    INSERT INTO admin_audit_log (admin_id, action, reason, metadata)
    VALUES (
      ${adminId || null}::uuid,
      'RESET_ALL_PRICING_AUTO',
      'Reset seluruh harga paket langganan & top-up ke mode otomatis FX Oracle',
      '{"mode":"auto_fx"}'::jsonb
    );
  `;

  return { resetAll: true };
}
