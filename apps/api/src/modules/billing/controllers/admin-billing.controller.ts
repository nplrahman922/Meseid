import type { Tx } from "../../../db/client";
import { errorResponse, successResponse } from "../../../logs";
import {
  listFreeQuotaPoliciesAction,
  upsertFreeQuotaPolicyAction,
  type UpsertFreePolicyInput,
} from "../actions/admin-free-policy.action";
import { adminGrantCreditAction, type AdminGrantCreditInput } from "../actions/admin-grant-credit.action";
import { adminSetProModeAction, type AdminSetProModeInput } from "../actions/admin-set-pro-mode.action";
import { BillingError } from "../billing.types";
import { publishOwnerRealtimeEvent } from "../../realtime";

export async function adminGrantCreditController({
  session,
  user,
  body,
  runAdminTx,
  set,
}: {
  session?: { email?: string } | null;
  user?: { email?: string };
  body: AdminGrantCreditInput;
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const adminEmail = session?.email || user?.email;
    const data = await runAdminTx((tx) =>
      adminGrantCreditAction(tx, { ...body, adminEmail })
    );
    publishOwnerRealtimeEvent(
      body.ownerId,
      ["langganan", "persona", "beranda", "auth"],
      "admin_grant_credit"
    );
    return successResponse({ data }, "Kredit AI USD berhasil diberikan oleh Admin");
  } catch (err: any) {
    if (err instanceof BillingError) {
      return errorResponse(set, err.code, err.message, err.statusCode);
    }
    return errorResponse(set, "ADMIN_GRANT_FAILED", err?.message || "Gagal menambah kredit USD", 400);
  }
}

export async function adminListFreePoliciesController({
  runAdminTx,
  set,
}: {
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runAdminTx((tx) => listFreeQuotaPoliciesAction(tx));
    return successResponse({ data }, "Daftar kebijakan kuota Free berhasil diambil");
  } catch (err: any) {
    return errorResponse(set, "LIST_POLICIES_FAILED", err?.message || "Gagal mengambil policy Free", 500);
  }
}

export async function adminUpsertFreePolicyController({
  session,
  body,
  runAdminTx,
  set,
}: {
  session?: { userId?: string; email?: string } | null;
  body: UpsertFreePolicyInput;
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const data = await runAdminTx((tx) =>
      upsertFreeQuotaPolicyAction(tx, body, session?.userId || null)
    );
    return successResponse({ data }, "Kebijakan kuota Free berhasil disimpan");
  } catch (err: any) {
    if (err instanceof BillingError) {
      return errorResponse(set, err.code, err.message, err.statusCode);
    }
    return errorResponse(set, "UPSERT_POLICY_FAILED", err?.message || "Gagal menyimpan policy Free", 400);
  }
}

export async function adminSetProModeController({
  session,
  user,
  body,
  runAdminTx,
  set,
}: {
  session?: { email?: string } | null;
  user?: { email?: string };
  body: AdminSetProModeInput;
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const adminEmail = session?.email || user?.email;
    const data = await runAdminTx((tx) =>
      adminSetProModeAction(tx, { ...body, adminEmail })
    );
    publishOwnerRealtimeEvent(
      body.ownerId,
      ["langganan", "persona", "beranda", "auth"],
      "admin_set_pro_mode"
    );
    return successResponse(
      { data },
      body.isUnlimited
        ? "Akun berhasil diatur ke mode Pro Unlimited"
        : "Akun dikembalikan ke mode Pro Saldo reguler"
    );
  } catch (err: any) {
    if (err instanceof BillingError) {
      return errorResponse(set, err.code, err.message, err.statusCode);
    }
    return errorResponse(set, "SET_PRO_MODE_FAILED", err?.message || "Gagal mengubah mode Pro akun", 400);
  }
}
