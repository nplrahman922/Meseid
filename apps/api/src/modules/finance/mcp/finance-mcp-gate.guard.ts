import { withOwnerContext, type Tx } from "../../../db/client";
import { getOwnerSubscriptionTierAction } from "../../owner/personalisasi/presets/actions/get-owner-subscription-tier.action";
import { resolveFinanceLocalization } from "./finance-reply-localizer";
import { renderFinanceMarkdownTemplate } from "./finance-template.loader";

export interface FinanceMcpGateResult {
  allowed: boolean;
  reason?: "ADMIN_PERSONA" | "NOT_VERIFIED_OWNER" | "PRO_REQUIRED";
  planName?: string;
  denialMessage?: string;
}

/**
 * Gerbang Keamanan 2 Kunci MCP Dokumen & Pembukuan (AND Logic Fail-Closed — Opsi 1 Full Parity Persona):
 * 1. `persona === "assistant"` (bukan mode toko `admin` / pelanggan publik)
 * 2. `tier === "pro"` aktif (`getOwnerSubscriptionTierAction`)
 *
 * Seluruh pengirim di chat pribadi maupun grup ber-persona `assistant` (Owner utama, co-owner,
 * maupun tim internal dalam grup Asisten) berhak mengakses pencatatan & MCP keuangan selama akun Pro aktif.
 */
export async function evaluateFinanceMcpGate(
  tx: Tx,
  ownerId: string,
  params: { persona: "assistant" | "admin"; isVerifiedOwner?: boolean; responseLanguage?: string; userMessage?: string }
): Promise<FinanceMcpGateResult> {
  const lang = resolveFinanceLocalization({
    responseLanguage: params.responseLanguage,
    userMessage: params.userMessage,
  }).fastLang;

  if (params.persona !== "assistant") {
    return {
      allowed: false,
      reason: "ADMIN_PERSONA",
      denialMessage: renderFinanceMarkdownTemplate(lang, "gate_admin"),
    };
  }

  const sub = await getOwnerSubscriptionTierAction(tx, ownerId);
  if (!sub.is_pro) {
    return {
      allowed: false,
      reason: "PRO_REQUIRED",
      planName: sub.plan_name,
      denialMessage: renderFinanceMarkdownTemplate(lang, "gate_pro_required"),
    };
  }

  return { allowed: true, planName: sub.plan_name };
}

export async function checkFinanceMcpGateWithOwnerTx(
  ownerId: string,
  userId: string,
  params: { persona: "assistant" | "admin"; isVerifiedOwner?: boolean; responseLanguage?: string; userMessage?: string }
): Promise<FinanceMcpGateResult> {
  if (params.persona !== "assistant") {
    return { allowed: false, reason: "ADMIN_PERSONA" };
  }
  return withOwnerContext(ownerId, userId, (tx) =>
    evaluateFinanceMcpGate(tx, ownerId, params)
  );
}
