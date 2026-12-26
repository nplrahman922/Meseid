import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { app } from "../../../src";
import { adminSql, withAdminContext, withSystemContext } from "../../../src/db/client";
import { signSession } from "../../../src/lib/session";
import {
  adminGrantCreditAction,
  adminSetProModeAction,
  checkAiAllowanceAction,
  getBillingSummaryAction,
  listCreditLedgerAction,
  recordAiUsageUsdAction,
} from "../../../src/modules/billing";
import {
  assertSafeTestDatabase,
  cleanupTestOwnerFixture,
  createTestOwnerFixture,
  type TestOwnerFixture,
} from "../../helpers/test-db-guard";

describe("Pro Modes (Pro Saldo vs Pro Unlimited) & Daily Quota ($0.0100/hari)", () => {
  let ownerFree: TestOwnerFixture;
  let ownerVip: TestOwnerFixture;
  let adminUserId: string;
  let adminToken: string;
  let ownerToken: string;

  beforeAll(async () => {
    await assertSafeTestDatabase();
    const runId = Date.now();
    ownerFree = await createTestOwnerFixture("daily-free");
    ownerVip = await createTestOwnerFixture("vip-pro");

    const [adminRow] = await adminSql<{ id: string; email: string }[]>`
      INSERT INTO users (google_sub, email, role, status)
      VALUES (${`sub-admin-vip-${runId}`}, ${`admin-vip-${runId}@meseid.test`}, 'admin', 'active')
      RETURNING id, email;
    `;
    adminUserId = adminRow.id;
    adminToken = signSession({ userId: adminRow.id, email: adminRow.email, role: "admin" });
    ownerToken = signSession({ userId: ownerVip.userId, email: `vip-${runId}@meseid.test`, role: "owner" });
  });

  afterAll(async () => {
    await adminSql`DELETE FROM credit_ledger WHERE owner_id IN (${ownerFree.ownerId}::uuid, ${ownerVip.ownerId}::uuid);`;
    await adminSql`DELETE FROM token_usage_logs WHERE owner_id IN (${ownerFree.ownerId}::uuid, ${ownerVip.ownerId}::uuid);`;
    await cleanupTestOwnerFixture(ownerFree);
    await cleanupTestOwnerFixture(ownerVip);
    if (adminUserId) {
      await adminSql`DELETE FROM users WHERE id = ${adminUserId}::uuid;`;
    }
  });

  it("1. Akun Gratis terbatasi kuota harian $0.0100/hari lalu reset saat lewat 00:00", async () => {
    const initial = await withSystemContext((tx) => checkAiAllowanceAction(tx, ownerFree.ownerId, { isOwner: true }));
    expect(initial.allowed).toBe(true);
    expect(initial.wallet.freeDailyLimitUsd).toBe(0.01);
    expect(initial.wallet.freeDailyRemainingUsd).toBe(0.01);

    // Habiskan $0.0100 dalam satu hari (masih sisa $0.0250 di kuota mingguan $0.0350)
    await withSystemContext((tx) =>
      recordAiUsageUsdAction(tx, {
        ownerId: ownerFree.ownerId,
        requestId: `daily-cap-${Date.now()}`,
        model: "openai/gpt-4o-mini",
        feature: "guardrail",
        providerCostUsd: 0.01,
        isGuardrail: true,
      })
    );

    const blockedDaily = await withSystemContext((tx) => checkAiAllowanceAction(tx, ownerFree.ownerId, { isOwner: true }));
    expect(blockedDaily.allowed).toBe(false);
    expect(blockedDaily.blockReason).toBe("FREE_DAILY_QUOTA_EXHAUSTED");
    expect(blockedDaily.wallet.freeDailyRemainingUsd).toBe(0);
    expect(blockedDaily.wallet.freeWeeklyRemainingUsd).toBeCloseTo(0.025, 5);

    // Simulasi pergantian hari 00:00 -> daily_spent_usd reset ke $0.00 sementara weekly tetap $0.0100
    await adminSql`UPDATE credit_wallets SET daily_resets_at = now() - interval '1 minute' WHERE owner_id = ${ownerFree.ownerId}::uuid;`;
    const nextDay = await withSystemContext((tx) => checkAiAllowanceAction(tx, ownerFree.ownerId, { isOwner: true }));
    expect(nextDay.allowed).toBe(true);
    expect(nextDay.wallet.dailySpentUsd).toBe(0);
    expect(nextDay.wallet.freeDailyRemainingUsd).toBe(0.01);
    expect(nextDay.wallet.freeWeeklyRemainingUsd).toBeCloseTo(0.025, 5);
  });

  it("2. Admin API /api/admin/billing/pro-mode mengatur Pro Unlimited vs Pro Saldo + log bersih tanpa 1.25x", async () => {
    // Owner biasa ditolak 403
    const forbidden = await app.handle(
      new Request("http://localhost/api/admin/billing/pro-mode", {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${ownerToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ownerId: ownerVip.ownerId, isUnlimited: true }),
      })
    );
    expect(forbidden.status).toBe(403);

    // Admin aktifkan Pro Unlimited untuk ownerVip
    const enableRes = await app.handle(
      new Request("http://localhost/api/admin/billing/pro-mode", {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ownerId: ownerVip.ownerId, isUnlimited: true, reason: "VIP Founder" }),
      })
    );
    const enableJson: any = await enableRes.json();
    if (enableRes.status !== 200) {
      throw new Error(`enableRes ${enableRes.status}: ${JSON.stringify(enableJson)}`);
    }
    expect(enableRes.status).toBe(200);
    expect(enableJson.data.proIsUnlimited).toBe(true);
    expect(enableJson.data.wallet.isPro).toBe(true);
    expect(enableJson.data.wallet.creditExhausted).toBe(false);

    // Pemakaian AI pada Pro Unlimited tidak memotong saldo, namun dailySpentUsd tetap tercatat
    const vipSpend = await withSystemContext((tx) =>
      recordAiUsageUsdAction(tx, {
        ownerId: ownerVip.ownerId,
        requestId: `vip-use-${Date.now()}`,
        model: "google/gemini-2.5-flash",
        feature: "chat",
        providerCostUsd: 0.04,
      })
    );
    expect(vipSpend?.billingMode).toBe("pro_unlimited");
    expect(vipSpend?.billedCostUsd).toBe(0);

    const summaryVip = await withSystemContext((tx) => getBillingSummaryAction(tx, ownerVip.ownerId));
    expect(summaryVip.wallet.proIsUnlimited).toBe(true);
    expect(summaryVip.wallet.dailySpentUsd).toBeCloseTo(0.04, 5);

    // Admin beri kredit $5 & matikan Pro Unlimited -> kembali ke Pro Saldo reguler + ledger bersih dari "1.25x"
    await withAdminContext(adminUserId, (tx) =>
      adminGrantCreditAction(tx, { ownerId: ownerVip.ownerId, amountUsd: 5.0, reason: "Saldo awal Pro Reguler" })
    );
    await withAdminContext(adminUserId, (tx) =>
      adminSetProModeAction(tx, { ownerId: ownerVip.ownerId, isUnlimited: false })
    );

    const saldoSpend = await withSystemContext((tx) =>
      recordAiUsageUsdAction(tx, {
        ownerId: ownerVip.ownerId,
        requestId: `saldo-use-${Date.now()}`,
        model: "google/gemini-2.5-flash",
        feature: "chat",
        providerCostUsd: 0.02,
      })
    );
    expect(saldoSpend?.billingMode).toBe("pro_wallet");
    expect(saldoSpend?.billedCostUsd).toBeCloseTo(0.025, 5);

    const ledger = await withSystemContext((tx) => listCreditLedgerAction(tx, ownerVip.ownerId, 10));
    expect(ledger.some((l) => /1\.25x/i.test(l.description))).toBe(false);
    expect(ledger.some((l) => /Pemakaian AI google\/gemini-2\.5-flash \(chat\)/.test(l.description))).toBe(true);
  });
});
