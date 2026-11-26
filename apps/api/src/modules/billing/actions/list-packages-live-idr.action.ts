import type { Tx } from "../../../db/client";
import { computeLockedIdrAmount, getEffectiveFxRateAction } from "../../fx";

/**
 * Mengambil daftar paket Langganan (Gratis/Pro) dan paket Top-Up Kredit USD
 * lengkap dengan harga live IDR (Mode Otomatis FX Oracle atau Override Manual Admin).
 */
export async function listPackagesLiveIdrAction(
  tx: Tx,
  options?: { includeInactiveTopups?: boolean }
) {
  const fx = await getEffectiveFxRateAction(tx);

  const planPrices = await tx<{
    id: string;
    plan_id: string;
    plan_name: string;
    display_name: string;
    billing_period: string;
    base_price_usd: string | number;
    monthly_credit_usd: string | number;
    manual_price_idr: string | number | null;
    default_base_price_usd: string | number | null;
    default_monthly_credit_usd: string | number | null;
    duration_days: number;
    features: any;
  }[]>`
    SELECT pp.id, pp.plan_id, p.name AS plan_name, p.display_name, pp.billing_period,
           pp.base_price_usd, pp.monthly_credit_usd, pp.manual_price_idr,
           pp.default_base_price_usd, pp.default_monthly_credit_usd,
           pp.duration_days, p.features
    FROM plan_prices pp
    JOIN plans p ON p.id = pp.plan_id
    ORDER BY p.base_price_usd ASC, pp.duration_days ASC;
  `;

  const includeInactive = Boolean(options?.includeInactiveTopups);
  const topupRows = await tx<{
    id: string;
    name: string;
    display_name: string;
    base_price_usd: string | number;
    credit_usd_amount: string | number;
    manual_price_idr: string | number | null;
    default_base_price_usd: string | number | null;
    default_credit_usd_amount: string | number | null;
    duration_days: number;
    is_active: boolean;
    allowed_payment_channels: string[] | null;
  }[]>`
    SELECT id, name, display_name, base_price_usd, credit_usd_amount,
           manual_price_idr, default_base_price_usd, default_credit_usd_amount,
           duration_days, is_active, allowed_payment_channels
    FROM topup_packages
    WHERE (${includeInactive} OR is_active = true) AND base_price_usd > 0
    ORDER BY display_order ASC, base_price_usd ASC;
  `;

  return {
    fx,
    plans: planPrices.map((row) => {
      const usd = Number(row.base_price_usd || 0);
      const monthlyCredit = Number(row.monthly_credit_usd || 0);
      const defaultUsd =
        row.default_base_price_usd !== null ? Number(row.default_base_price_usd) : usd;
      const defaultCredit =
        row.default_monthly_credit_usd !== null
          ? Number(row.default_monthly_credit_usd)
          : monthlyCredit;
      const autoPriceIdr =
        usd > 0 ? computeLockedIdrAmount(usd, fx.appliedRateIdr, fx.roundingStepIdr) : 0;
      const manualPriceIdr =
        row.manual_price_idr !== null && Number(row.manual_price_idr) > 0
          ? Number(row.manual_price_idr)
          : null;
      const isCustomUsd = Math.abs(usd - defaultUsd) > 0.0001 || Math.abs(monthlyCredit - defaultCredit) > 0.0001;
      const pricingMode: "manual" | "auto_fx" = manualPriceIdr !== null ? "manual" : "auto_fx";

      return {
        id: String(row.id),
        planId: String(row.plan_id),
        planName: row.plan_name,
        displayName: row.display_name,
        billingPeriod: row.billing_period,
        basePriceUsd: usd,
        monthlyCreditUsd: monthlyCredit,
        defaultBasePriceUsd: defaultUsd,
        defaultMonthlyCreditUsd: defaultCredit,
        durationDays: Number(row.duration_days),
        autoPriceIdr,
        manualPriceIdr,
        pricingMode,
        isModifiedFromDefault: manualPriceIdr !== null || isCustomUsd,
        priceIdr: manualPriceIdr !== null ? Math.round(manualPriceIdr) : autoPriceIdr,
        features: row.features || {},
      };
    }),
    topupPackages: topupRows.map((pkg) => {
      const baseUsd = Number(pkg.base_price_usd);
      const creditUsd = Number(pkg.credit_usd_amount);
      const defaultUsd =
        pkg.default_base_price_usd !== null ? Number(pkg.default_base_price_usd) : baseUsd;
      const defaultCredit =
        pkg.default_credit_usd_amount !== null ? Number(pkg.default_credit_usd_amount) : creditUsd;
      const autoPriceIdr = computeLockedIdrAmount(baseUsd, fx.appliedRateIdr, fx.roundingStepIdr);
      const manualPriceIdr =
        pkg.manual_price_idr !== null && Number(pkg.manual_price_idr) > 0
          ? Number(pkg.manual_price_idr)
          : null;
      const isCustomUsd =
        Math.abs(baseUsd - defaultUsd) > 0.0001 || Math.abs(creditUsd - defaultCredit) > 0.0001;
      const pricingMode: "manual" | "auto_fx" = manualPriceIdr !== null ? "manual" : "auto_fx";

      return {
        id: String(pkg.id),
        packageCode: pkg.name,
        displayName: pkg.display_name,
        basePriceUsd: baseUsd,
        creditUsdAmount: creditUsd,
        defaultBasePriceUsd: defaultUsd,
        defaultCreditUsdAmount: defaultCredit,
        bonusUsd: Math.round(Math.max(0, creditUsd - baseUsd) * 100) / 100,
        durationDays: Number(pkg.duration_days || 90),
        isActive: Boolean(pkg.is_active),
        autoPriceIdr,
        manualPriceIdr,
        pricingMode,
        isModifiedFromDefault: manualPriceIdr !== null || isCustomUsd || !pkg.is_active,
        priceIdr: manualPriceIdr !== null ? Math.round(manualPriceIdr) : autoPriceIdr,
        allowedPaymentChannels: pkg.allowed_payment_channels || null,
      };
    }),
  };
}
