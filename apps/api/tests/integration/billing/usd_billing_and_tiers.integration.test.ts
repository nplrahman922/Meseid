import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import crypto from "node:crypto";
import { app } from "../../../src";
import { adminSql, withAdminContext, withOwnerContext, withSystemContext } from "../../../src/db/client";
import { signSession } from "../../../src/lib/session";
import { chatWithFallback } from "../../../src/adapters/ai/client/chat-fallback";
import {
  adminGrantCreditAction,
  checkAiAllowanceAction,
  createMidtransCheckoutAction,
  getBillingSummaryAction,
  handleMidtransWebhookAction,
  listPackagesLiveIdrAction,
  reconcilePendingOrderAction,
  recordAiUsageUsdAction,
  syncWalletSnapshotAction,
  upsertFreeQuotaPolicyAction,
} from "../../../src/modules/billing";
import { PresetResolver } from "../../../src/modules/chat/pipeline/preset-resolver";
import { evaluateFinanceMcpGate } from "../../../src/modules/finance";
import { computeLockedIdrAmount, fetchLiveUsdIdrAction } from "../../../src/modules/fx";
import {
  assertSafeTestDatabase,
  cleanupTestOwnerFixture,
  createTestOwnerFixture,
  type TestOwnerFixture,
} from "../../helpers/test-db-guard";

const TEST_SERVER_KEY = "SB-Mid-server-TESTKEY_UNIT_123456";

function signMidtrans(orderId: string, statusCode: string, grossAmount: string, key = TEST_SERVER_KEY) {
  return crypto.createHash("sha512").update(`${orderId}${statusCode}${grossAmount}${key}`, "utf8").digest("hex");
}

async function apiReq(urlPath: string, token: string, method = "GET", body?: any) {
  return app.handle(
    new Request(`http://localhost${urlPath}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    })
  );
}

describe("Free/Pro USD Credit, FX Oracle, Free Quota Policies & Midtrans Billing", () => {
  let ownerFree: TestOwnerFixture;
  let ownerPro: TestOwnerFixture;
  let tokenFree: string;
  let tokenPro: string;

  beforeAll(async () => {
    await assertSafeTestDatabase();
    await adminSql`
      INSERT INTO ai_models (provider, model_id, tier, currency, enabled, price_input_per_1m, price_output_per_1m)
      VALUES
        ('google', 'google/gemini-2.5-flash', 'pro', 'USD', true, 0.1500, 0.6000),
        ('nvidia', 'nvidia/nemotron-3.5-lightning-free', 'free', 'USD', true, 0.0000, 0.0000)
      ON CONFLICT (model_id) DO NOTHING;
    `;
    const runId = Date.now();
    ownerFree = await createTestOwnerFixture("usd-free", `usdfree-${runId}@test.local`, "toko");
    ownerPro = await createTestOwnerFixture("usd-pro", `usdpro-${runId}@test.local`, "kuliner");
    tokenFree = signSession({ userId: ownerFree.userId, email: ownerFree.email, role: "owner" });
    tokenPro = signSession({ userId: ownerPro.userId, email: ownerPro.email, role: "owner" });
  });

  afterAll(async () => {
    await adminSql`DELETE FROM free_quota_policies WHERE policy_code LIKE 'test_promo_%';`;
    await adminSql`DELETE FROM payment_history WHERE owner_id IN (${ownerFree.ownerId}::uuid, ${ownerPro.ownerId}::uuid);`;
    await adminSql`DELETE FROM credit_ledger WHERE owner_id IN (${ownerFree.ownerId}::uuid, ${ownerPro.ownerId}::uuid);`;
    await adminSql`DELETE FROM token_usage_logs WHERE owner_id IN (${ownerFree.ownerId}::uuid, ${ownerPro.ownerId}::uuid);`;
    await adminSql`DELETE FROM fx_rates WHERE source LIKE 'mock-%';`;
    await cleanupTestOwnerFixture(ownerFree);
    await cleanupTestOwnerFixture(ownerPro);
  });

  it("1. FX Oracle fallback, Anomaly Guard >10% & rumus pembulatan Rp 500 + buffer 2%", async () => {
    const locked = computeLockedIdrAmount(5.0, 18273.21 * 1.02, 500);
    expect(locked).toBe(93500);

    const mockFetch = (async (url: string) => {
      if (url.includes("open.er-api.com")) throw new Error("timeout");
      return new Response(JSON.stringify({ rates: { IDR: 18300 } }), { status: 200 });
    }) as typeof fetch;

    const synced = await withSystemContext((tx) =>
      fetchLiveUsdIdrAction(tx, { fetchFn: mockFetch, skipRedis: true })
    );
    expect(synced.success).toBe(true);
    expect(synced.rate).toBe(18300);

    const anomalyFetch = (async (url: string) => {
      if (url.includes("open.er-api.com")) {
        return new Response(JSON.stringify({ rates: { IDR: 25000 } }), { status: 200 });
      }
      return new Response(JSON.stringify({ rates: { IDR: 18300 } }), { status: 200 });
    }) as typeof fetch;

    const anomalyRes = await withSystemContext((tx) =>
      fetchLiveUsdIdrAction(tx, { fetchFn: anomalyFetch, skipRedis: true })
    );
    expect(anomalyRes.success).toBe(false);
    expect(anomalyRes.anomalyRejected).toBe(true);
    expect(anomalyRes.rate).toBe(18300);
  });

  it("2. Free Weekly Quota ($0.035/wk), exhausted pause, Promo Unlimited switch, & Monday rollover", async () => {
    const pre = await withSystemContext((tx) => checkAiAllowanceAction(tx, ownerFree.ownerId, { isOwner: true }));
    expect(pre.allowed).toBe(true);
    expect(pre.wallet.freeWeeklyLimitUsd).toBe(0.035);
    expect(pre.wallet.freeIsUnlimited).toBe(false);

    // Spend $0.035 on Free guardrail
    await withSystemContext((tx) =>
      recordAiUsageUsdAction(tx, {
        ownerId: ownerFree.ownerId,
        requestId: `free-spend-1-${Date.now()}`,
        model: "openai/gpt-4o-mini",
        feature: "guardrail",
        providerCostUsd: 0.035,
        isGuardrail: true,
        inputTokens: 12000,
        outputTokens: 3000,
      })
    );

    const blocked = await withSystemContext((tx) => checkAiAllowanceAction(tx, ownerFree.ownerId, { isOwner: true }));
    expect(blocked.allowed).toBe(false);
    expect(blocked.blockReason).toBe("FREE_WEEKLY_QUOTA_EXHAUSTED");

    // Admin activates Promo Unlimited in free_quota_policies
    await withAdminContext(ownerFree.userId, (tx) =>
      upsertFreeQuotaPolicyAction(tx, {
        policyCode: `test_promo_${ownerFree.ownerId.slice(0, 8)}`,
        displayName: "Promo Launching Unlimited",
        promoLabel: "Promo Spesial Unlimited",
        scopeType: "owner",
        ownerId: ownerFree.ownerId,
        weeklyCreditUsd: 0.035,
        isUnlimited: true,
        isActive: true,
        priority: 100,
      })
    );

    const promoOpen = await withSystemContext((tx) => checkAiAllowanceAction(tx, ownerFree.ownerId, { isOwner: true }));
    expect(promoOpen.allowed).toBe(true);
    expect(promoOpen.wallet.freeIsUnlimited).toBe(true);

    // Usage during promo still records to ledger for admin subsidy audit
    const promoRec = await withSystemContext((tx) =>
      recordAiUsageUsdAction(tx, {
        ownerId: ownerFree.ownerId,
        requestId: `free-promo-spend-${Date.now()}`,
        model: "openai/gpt-4o-mini",
        feature: "guardrail",
        providerCostUsd: 0.002,
        isGuardrail: true,
      })
    );
    expect(promoRec?.billingMode).toBe("free_promo_unlimited");

    // Disable promo & simulate past Monday reset -> lazy rollover resets spent to $0.00
    await adminSql`DELETE FROM free_quota_policies WHERE owner_id = ${ownerFree.ownerId}::uuid;`;
    await adminSql`UPDATE credit_wallets SET free_weekly_resets_at = now() - interval '1 minute' WHERE owner_id = ${ownerFree.ownerId}::uuid;`;

    const mondayReset = await withSystemContext((tx) => checkAiAllowanceAction(tx, ownerFree.ownerId, { isOwner: true }));
    expect(mondayReset.allowed).toBe(true);
    expect(mondayReset.wallet.freeWeeklySpentUsd).toBe(0);
    expect(mondayReset.wallet.freeWeeklyRemainingUsd).toBe(0.035);
  });

  it("3. Midtrans Fail-Closed 503, Free 403 Top-Up Block, Quote Lock, Webhook Signature & Monotone Guard", async () => {
    // Live HTTP endpoints return valid summary & packages
    const sumRes = await apiReq("/api/billing/summary", tokenFree);
    expect(sumRes.status).toBe(200);
    const pkgRes = await apiReq("/api/billing/packages", tokenFree);
    expect(pkgRes.status).toBe(200);
    const pkgJson: any = await pkgRes.json();
    expect(pkgJson.data.topupPackages.length).toBeGreaterThanOrEqual(4);

    // Without MIDTRANS_SERVER_KEY -> fail-closed 503 PAYMENT_GATEWAY_NOT_CONFIGURED on subscription checkout
    const fail503 = await apiReq("/api/billing/checkout", tokenPro, "POST", {
      productType: "subscription",
      billingPeriod: "monthly",
    });
    expect(fail503.status).toBe(503);
    const fail503Json: any = await fail503.json();
    expect(fail503Json.error).toBe("PAYMENT_GATEWAY_NOT_CONFIGURED");

    // Free user mencoba Top-Up -> ditolak 403 PRO_REQUIRED
    await expect(
      withSystemContext((tx) =>
        createMidtransCheckoutAction(
          tx,
          { id: ownerFree.ownerId, userId: ownerFree.userId, email: ownerFree.email, businessName: "Toko Free" },
          { productType: "topup", packageCode: "credit_starter" },
          { serverKey: TEST_SERVER_KEY, createSnapFn: async () => ({ token: "snap-1", redirect_url: "https://snap.test/1" }) }
        )
      )
    ).rejects.toThrow(/Paket Pro/i);

    // OwnerPro checkout Pro Yearly ($50) via mock Midtrans
    const firstOrder = await withSystemContext((tx) =>
      createMidtransCheckoutAction(
        tx,
        { id: ownerPro.ownerId, userId: ownerPro.userId, email: ownerPro.email, businessName: "Resto Pro" },
        { productType: "subscription", billingPeriod: "yearly" },
        { serverKey: TEST_SERVER_KEY, createSnapFn: async () => ({ token: "snap-yr-1", redirect_url: "https://snap.test/yr1" }) }
      )
    );
    expect(firstOrder.basePriceUsd).toBe(50);

    // Double checkout expires prior pending order (Celah #6)
    const secondOrder = await withSystemContext((tx) =>
      createMidtransCheckoutAction(
        tx,
        { id: ownerPro.ownerId, userId: ownerPro.userId, email: ownerPro.email, businessName: "Resto Pro" },
        { productType: "subscription", billingPeriod: "yearly" },
        { serverKey: TEST_SERVER_KEY, createSnapFn: async () => ({ token: "snap-yr-2", redirect_url: "https://snap.test/yr2" }) }
      )
    );
    const [expiredPrev] = await adminSql<{ status: string }[]>`
      SELECT status FROM payment_history WHERE order_id = ${firstOrder.orderId};
    `;
    expect(expiredPrev.status).toBe("expire");

    // Invalid signature -> 401
    await expect(
      withSystemContext((tx) =>
        handleMidtransWebhookAction(
          tx,
          {
            order_id: secondOrder.orderId,
            status_code: "200",
            gross_amount: `${secondOrder.lockedAmountIdr}.00`,
            signature_key: "forged-sig",
            transaction_status: "settlement",
          },
          { serverKey: TEST_SERVER_KEY }
        )
      )
    ).rejects.toThrow(/Signature webhook/i);

    // Valid signature via dedicated Signature Secret Key (Midtrans Multi-Server-Key v3)
    const grossStr = `${secondOrder.lockedAmountIdr}.00`;
    const validSig = signMidtrans(secondOrder.orderId, "200", grossStr);
    const { MidtransAdapter } = await import("../../../src/modules/billing");
    expect(
      MidtransAdapter.verifySignature({
        orderId: secondOrder.orderId,
        statusCode: "200",
        grossAmount: grossStr,
        signatureKey: signMidtrans(secondOrder.orderId, "200", grossStr, "Mid-server-global-sig"),
        serverKey: TEST_SERVER_KEY,
        signatureSecretKey: "Mid-server-global-sig",
      })
    ).toBe(true);

    const webhookRes = await withSystemContext((tx) =>
      handleMidtransWebhookAction(
        tx,
        {
          order_id: secondOrder.orderId,
          status_code: "200",
          gross_amount: grossStr,
          signature_key: validSig,
          transaction_status: "settlement",
          transaction_id: `mid-tx-${Date.now()}`,
        },
        { serverKey: TEST_SERVER_KEY }
      )
    );
    expect(webhookRes.status).toBe("settlement");
    expect(webhookRes.activation.status).toBe("activated");

    // Monotone guard: late expire notification cannot downgrade settled order
    const lateExpire = await withSystemContext((tx) =>
      handleMidtransWebhookAction(
        tx,
        {
          order_id: secondOrder.orderId,
          status_code: "200",
          gross_amount: grossStr,
          signature_key: validSig,
          transaction_status: "expire",
        },
        { serverKey: TEST_SERVER_KEY }
      )
    );
    expect(lateExpire.activation.status).toBe("ignored_monotone_guard");

    const walletAfterPro = await withSystemContext((tx) => syncWalletSnapshotAction(tx, ownerPro.ownerId));
    expect(walletAfterPro.isPro).toBe(true);
    expect(walletAfterPro.includedBalanceUsd).toBe(2);

    // $3.00 starter package enforces QRIS/E-Wallet only (Celah #5)
    let capturedEnabledPayments: any = null;
    const topup3 = await withSystemContext((tx) =>
      createMidtransCheckoutAction(
        tx,
        { id: ownerPro.ownerId, userId: ownerPro.userId, email: ownerPro.email, businessName: "Resto Pro" },
        { productType: "topup", packageCode: "credit_starter" },
        {
          serverKey: TEST_SERVER_KEY,
          createSnapFn: async (p) => {
            capturedEnabledPayments = p.enabledPayments;
            return { token: "snap-top3", redirect_url: "https://snap.test/top3" };
          },
        }
      )
    );
    expect(capturedEnabledPayments).toEqual(["qris", "gopay", "shopeepay", "other_qris"]);

    const top3Gross = `${topup3.lockedAmountIdr}.00`;
    await withSystemContext((tx) =>
      handleMidtransWebhookAction(
        tx,
        {
          order_id: topup3.orderId,
          status_code: "200",
          gross_amount: top3Gross,
          signature_key: signMidtrans(topup3.orderId, "200", top3Gross),
          transaction_status: "settlement",
        },
        { serverKey: TEST_SERVER_KEY }
      )
    );

    const walletWithTopup = await withSystemContext((tx) => syncWalletSnapshotAction(tx, ownerPro.ownerId));
    expect(walletWithTopup.totalProCreditUsd).toBe(5); // $2 included + $3 top-up

    // Reconcile pending order directly via Midtrans Status API fallback (instant UI sync without waiting webhook)
    const pendingTop5 = await withSystemContext((tx) =>
      createMidtransCheckoutAction(
        tx,
        { id: ownerPro.ownerId, userId: ownerPro.userId, email: ownerPro.email, businessName: "Resto Pro" },
        { productType: "topup", packageCode: "credit_standard" },
        { serverKey: TEST_SERVER_KEY, createSnapFn: async () => ({ token: "snap-top5", redirect_url: "https://snap.test/top5" }) }
      )
    );
    const recRes = await withSystemContext((tx) =>
      reconcilePendingOrderAction(tx, ownerPro.ownerId, pendingTop5.orderId, {
        serverKey: TEST_SERVER_KEY,
        getStatusFn: async () => ({
          order_id: pendingTop5.orderId,
          status_code: "200",
          gross_amount: `${pendingTop5.lockedAmountIdr}.00`,
          transaction_status: "settlement",
          fraud_status: "accept",
          payment_type: "qris",
          transaction_id: `rec-tx-${Date.now()}`,
        }),
      })
    );
    expect(recRes.reconciled).toBe(true);
    expect(recRes.status).toBe("settlement");
    const walletAfterReconcile = await withSystemContext((tx) => syncWalletSnapshotAction(tx, ownerPro.ownerId));
    expect(walletAfterReconcile.totalProCreditUsd).toBe(10); // $5 + $5 reconciled top-up

    // Reset test balance back cleanly or adjust next drain expectation ($10 -> drain needs providerCost >= $8.10)
    await adminSql`UPDATE credit_topup_lots SET remaining_usd = 3.000000 WHERE order_id = ${pendingTop5.orderId};`;
    await adminSql`UPDATE credit_topup_lots SET remaining_usd = 0, status = 'exhausted' WHERE order_id = ${topup3.orderId};`;
  });

  it("4. Pro saldo $0.00 auto-fallback Nemotron Free, lock 403 CREDIT_EXHAUSTED model, tapi MCP & Dokumen Pro TETAP AKTIF", async () => {
    // Simpan preferensi model Pro owner ke gemini-2.5-flash (akan dipertahankan saat saldo habis)
    const setProModel = await apiReq("/api/owner/personalisasi", tokenPro, "PUT", {
      assistant_model_id: "google/gemini-2.5-flash",
    });
    expect(setProModel.status).toBe(200);

    // Habiskan seluruh $5.00 + sedikit overrun untuk uji clamp $0.00 (providerCost $4.10 * 1.25 = $5.125)
    const drain = await withSystemContext((tx) =>
      recordAiUsageUsdAction(tx, {
        ownerId: ownerPro.ownerId,
        requestId: `drain-pro-${Date.now()}`,
        model: "google/gemini-2.5-flash",
        feature: "chat",
        providerCostUsd: 4.1,
        inputTokens: 100000,
        outputTokens: 50000,
      })
    );
    expect(drain?.remainingProUsd).toBe(0);
    expect(drain?.creditExhausted).toBe(true);

    // PresetResolver runtime jatuh aman ke nemotron-free tanpa menimpa bot_configs
    const runtimePreset = await PresetResolver.resolveRuntimePreset(ownerPro.ownerId, "assistant");
    expect(runtimePreset.preset_code).toBe("nemotron-free");

    // GET /models menandai credit_exhausted = true & PUT model Pro ditolak 403 CREDIT_EXHAUSTED
    const modelsRes = await apiReq("/api/owner/personalisasi/models", tokenPro);
    const modelsBody: any = await modelsRes.json();
    expect(modelsBody.data.credit_exhausted).toBe(true);
    expect(modelsBody.data.saved_assistant_model_id).toBe("google/gemini-2.5-flash");

    const blockedPick = await apiReq("/api/owner/personalisasi", tokenPro, "PUT", {
      assistant_model_id: "google/gemini-2.5-flash",
    });
    expect(blockedPick.status).toBe(403);
    const blockedBody: any = await blockedPick.json();
    expect(blockedBody.error).toBe("CREDIT_EXHAUSTED");

    // KEBIJAKAN INTI USER: Walau saldo Pro $0.00, MCP Keuangan & chat di Nemotron Free TETAP DIIZINKAN!
    const mcpGate = await withOwnerContext(ownerPro.ownerId, ownerPro.userId, (tx) =>
      evaluateFinanceMcpGate(tx, ownerPro.ownerId, { persona: "assistant", isVerifiedOwner: true })
    );
    expect(mcpGate.allowed).toBe(true);

    const freeModelAllowance = await withSystemContext((tx) =>
      checkAiAllowanceAction(tx, ownerPro.ownerId, { isPaidModel: false, isOwner: true })
    );
    expect(freeModelAllowance.allowed).toBe(true);
    expect(freeModelAllowance.mustForceFreeModel).toBe(true);

    // Admin Top-Up memulihkan akses model Pro otomatis
    await withAdminContext(ownerPro.userId, (tx) =>
      adminGrantCreditAction(tx, { ownerId: ownerPro.ownerId, amountUsd: 2.0, reason: "Promo refill admin" })
    );
    const restoredPreset = await PresetResolver.resolveRuntimePreset(ownerPro.ownerId, "assistant");
    expect(restoredPreset.model_id).toBe("google/gemini-2.5-flash");
  });

  it("5. chatWithFallback tierPolicy='free_only' menolak fallback tersembunyi ke gpt-4o-mini", async () => {
    const res = await chatWithFallback(
      {
        model: "nonexistent/free-model",
        messages: [{ role: "user", content: "halo" }],
        tierPolicy: "free_only",
        timeout_ms: 500,
      },
      ["openai/gpt-4o-mini"]
    ).catch((e) => ({ model: String(e?.message || e) }));

    expect(res.model).toContain("nvidia/nemotron-3.5-lightning-free");
    expect(res.model).not.toContain("gpt-4o-mini");
  });
});
