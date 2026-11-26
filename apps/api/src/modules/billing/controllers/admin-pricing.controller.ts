import type { Tx } from "../../../db/client";
import { errorResponse, successResponse, type SetContext } from "../../../logs";
import { isValidUuid } from "../../admin/actions/get-admin-owner-detail.action";
import { BillingError } from "../billing.types";
import { listPackagesLiveIdrAction } from "../actions/list-packages-live-idr.action";
import {
  adminResetAllPricingAutoAction,
  adminResetPlanPriceAutoAction,
  adminResetTopupPackageAutoAction,
  adminUpdatePlanPriceAction,
  adminUpdateTopupPackageAction,
} from "../actions/admin-pricing.action";

interface PricingCtx {
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: SetContext;
  session?: { userId?: string } | null;
  params?: { id?: string };
  body?: any;
}

export async function adminGetFxAndPricingController({ runAdminTx, set }: PricingCtx) {
  try {
    const data = await runAdminTx((tx) =>
      listPackagesLiveIdrAction(tx, { includeInactiveTopups: true })
    );
    return successResponse(data, "Status FX Oracle & katalog harga paket berhasil dimuat");
  } catch (err: any) {
    return errorResponse(set, "FX_PRICING_FAILED", err?.message || "Gagal memuat FX & paket", 500);
  }
}

export async function adminUpdatePlanPriceController({
  runAdminTx,
  set,
  session,
  params,
  body,
}: PricingCtx) {
  try {
    const id = params?.id || "";
    if (!isValidUuid(id)) {
      return errorResponse(set, "INVALID_PLAN_PRICE_ID", "ID harga paket tidak valid", 400);
    }
    const updated = await runAdminTx((tx) =>
      adminUpdatePlanPriceAction(tx, { ...body, planPriceId: id }, session?.userId)
    );
    return successResponse({ data: updated }, "Harga paket langganan berhasil diperbarui");
  } catch (err: any) {
    if (err instanceof BillingError) {
      return errorResponse(set, err.code, err.message, err.statusCode);
    }
    return errorResponse(set, "UPDATE_PLAN_PRICE_FAILED", err?.message || "Gagal memperbarui harga paket", 400);
  }
}

export async function adminResetPlanPriceAutoController({
  runAdminTx,
  set,
  session,
  params,
}: PricingCtx) {
  try {
    const id = params?.id || "";
    if (!isValidUuid(id)) {
      return errorResponse(set, "INVALID_PLAN_PRICE_ID", "ID harga paket tidak valid", 400);
    }
    const updated = await runAdminTx((tx) =>
      adminResetPlanPriceAutoAction(tx, id, session?.userId)
    );
    return successResponse({ data: updated }, "Harga paket berhasil direset ke mode otomatis FX Oracle");
  } catch (err: any) {
    if (err instanceof BillingError) {
      return errorResponse(set, err.code, err.message, err.statusCode);
    }
    return errorResponse(set, "RESET_PLAN_PRICE_FAILED", err?.message || "Gagal mereset harga paket", 400);
  }
}

export async function adminUpdateTopupPackageController({
  runAdminTx,
  set,
  session,
  params,
  body,
}: PricingCtx) {
  try {
    const id = params?.id || "";
    if (!isValidUuid(id)) {
      return errorResponse(set, "INVALID_PACKAGE_ID", "ID paket top-up tidak valid", 400);
    }
    const updated = await runAdminTx((tx) =>
      adminUpdateTopupPackageAction(tx, { ...body, packageId: id }, session?.userId)
    );
    return successResponse({ data: updated }, "Harga paket top-up berhasil diperbarui");
  } catch (err: any) {
    if (err instanceof BillingError) {
      return errorResponse(set, err.code, err.message, err.statusCode);
    }
    return errorResponse(set, "UPDATE_TOPUP_FAILED", err?.message || "Gagal memperbarui paket top-up", 400);
  }
}

export async function adminResetTopupPackageAutoController({
  runAdminTx,
  set,
  session,
  params,
}: PricingCtx) {
  try {
    const id = params?.id || "";
    if (!isValidUuid(id)) {
      return errorResponse(set, "INVALID_PACKAGE_ID", "ID paket top-up tidak valid", 400);
    }
    const updated = await runAdminTx((tx) =>
      adminResetTopupPackageAutoAction(tx, id, session?.userId)
    );
    return successResponse({ data: updated }, "Harga paket top-up berhasil direset ke mode otomatis FX Oracle");
  } catch (err: any) {
    if (err instanceof BillingError) {
      return errorResponse(set, err.code, err.message, err.statusCode);
    }
    return errorResponse(set, "RESET_TOPUP_FAILED", err?.message || "Gagal mereset paket top-up", 400);
  }
}

export async function adminResetAllPricingAutoController({
  runAdminTx,
  set,
  session,
}: PricingCtx) {
  try {
    const data = await runAdminTx((tx) => adminResetAllPricingAutoAction(tx, session?.userId));
    return successResponse(data, "Seluruh harga paket langganan & top-up direset ke mode otomatis FX Oracle");
  } catch (err: any) {
    return errorResponse(set, "RESET_ALL_PRICING_FAILED", err?.message || "Gagal mereset seluruh harga", 500);
  }
}
