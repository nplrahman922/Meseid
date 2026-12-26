import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { adminSql, withAdminContext } from "../../../src/db/client";
import {
  adminGetFxAndPricingController,
  adminUpdatePlanPriceController,
  adminResetPlanPriceAutoController,
  adminUpdateTopupPackageController,
  adminResetTopupPackageAutoController,
  adminListPaymentsController,
} from "../../../src/modules/billing";

describe("Admin Panel Kanal 5: Kuota & Paket (Edit Harga Manual + Reset Otomatis FX)", () => {
  it("1. Skema billing & security serta seluruh berkas backend kuota-paket mematuhi AGENTS.md (< 400 baris)", () => {
    const tblPath = path.resolve(__dirname, "../../../src/db/schema/02_tables/04_billing_ai.sql");
    const secPath = path.resolve(__dirname, "../../../src/db/schema/06_security/02_billing_ai_ops_rls.sql");
    expect(fs.existsSync(tblPath)).toBe(true);
    expect(fs.existsSync(secPath)).toBe(true);
    const tblSql = fs.readFileSync(tblPath, "utf8");
    const secSql = fs.readFileSync(secPath, "utf8");
    expect(tblSql).toContain("manual_price_idr");
    expect(tblSql).toContain("default_base_price_usd");
    expect(secSql).toContain("meseid_admin_ctx");

    const checked = [
      "../../../src/modules/billing/actions/list-packages-live-idr.action.ts",
      "../../../src/modules/billing/actions/create-midtrans-checkout.action.ts",
      "../../../src/modules/billing/actions/admin-free-policy.action.ts",
      "../../../src/modules/billing/actions/admin-pricing.action.ts",
      "../../../src/modules/billing/actions/admin-list-payments.action.ts",
      "../../../src/modules/billing/controllers/admin-pricing.controller.ts",
      "../../../src/modules/billing/controllers/admin-payments.controller.ts",
      "../../../src/routes/admin-billing.ts",
      "../../../src/routes/admin.ts",
    ];
    for (const rel of checked) {
      const lines = fs.readFileSync(path.resolve(__dirname, rel), "utf8").split("\n").length;
      expect(lines).toBeLessThanOrEqual(400);
    }
  });

  it("2. Edit harga Manual IDR & Reset ke Mode Otomatis FX bekerja penuh di bawah RLS meseid_admin_ctx", async () => {
    const [adminUser] = await adminSql<{ id: string }[]>`
      SELECT id FROM users WHERE role = 'admin' LIMIT 1;
    `;
    const adminId = adminUser?.id || "00000000-0000-0000-0000-000000000001";

    const initial: any = await adminGetFxAndPricingController({
      runAdminTx: (fn) => withAdminContext(adminId, fn),
      set: {},
    });
    expect(initial.status).toBe("ok");
    expect(initial.fx.appliedRateIdr).toBeGreaterThan(0);
    expect(initial.plans.length).toBeGreaterThanOrEqual(2);
    expect(initial.topupPackages.length).toBeGreaterThanOrEqual(1);

    const proMonthly = initial.plans.find(
      (p: any) => p.planName === "pro" && p.billingPeriod === "monthly"
    );
    const gratisPlan = initial.plans.find((p: any) => p.planName === "gratis");
    expect(proMonthly).toBeDefined();

    // Paket Gratis tidak boleh diubah harganya
    if (gratisPlan) {
      const freeSet: { status?: number | string } = {};
      await adminUpdatePlanPriceController({
        runAdminTx: (fn) => withAdminContext(adminId, fn),
        set: freeSet,
        session: { userId: adminId },
        params: { id: gratisPlan.id },
        body: { manualPriceIdr: 50000 },
      });
      expect(freeSet.status).toBe(400);
    }

    // Override Pro Monthly ke harga manual Rp 79.000
    const updSet: { status?: number | string } = {};
    await adminUpdatePlanPriceController({
      runAdminTx: (fn) => withAdminContext(adminId, fn),
      set: updSet,
      session: { userId: adminId },
      params: { id: proMonthly.id },
      body: { basePriceUsd: 5.5, manualPriceIdr: 79000, reason: "Uji harga manual" },
    });
    expect(updSet.status).toBeUndefined();

    const afterManual: any = await adminGetFxAndPricingController({
      runAdminTx: (fn) => withAdminContext(adminId, fn),
      set: {},
    });
    const proAfterManual = afterManual.plans.find((p: any) => p.id === proMonthly.id);
    expect(proAfterManual.pricingMode).toBe("manual");
    expect(proAfterManual.priceIdr).toBe(79000);
    expect(proAfterManual.isModifiedFromDefault).toBe(true);

    // Reset Pro Monthly kembali ke mode otomatis FX Oracle
    const resetSet: { status?: number | string } = {};
    await adminResetPlanPriceAutoController({
      runAdminTx: (fn) => withAdminContext(adminId, fn),
      set: resetSet,
      session: { userId: adminId },
      params: { id: proMonthly.id },
    });
    expect(resetSet.status).toBeUndefined();

    const afterReset: any = await adminGetFxAndPricingController({
      runAdminTx: (fn) => withAdminContext(adminId, fn),
      set: {},
    });
    const proAfterReset = afterReset.plans.find((p: any) => p.id === proMonthly.id);
    expect(proAfterReset.pricingMode).toBe("auto_fx");
    expect(proAfterReset.manualPriceIdr).toBeNull();
    expect(proAfterReset.priceIdr).toBe(proAfterReset.autoPriceIdr);
    expect(proAfterReset.basePriceUsd).toBeCloseTo(proAfterReset.defaultBasePriceUsd, 4);

    // Uji juga pada 1 paket Top-Up: override manual lalu reset otomatis
    const firstTopup = initial.topupPackages[0];
    await adminUpdateTopupPackageController({
      runAdminTx: (fn) => withAdminContext(adminId, fn),
      set: {},
      session: { userId: adminId },
      params: { id: firstTopup.id },
      body: { manualPriceIdr: 45000, reason: "Uji promo topup" },
    });
    const checkTopup: any = await adminGetFxAndPricingController({
      runAdminTx: (fn) => withAdminContext(adminId, fn),
      set: {},
    });
    const topupManual = checkTopup.topupPackages.find((t: any) => t.id === firstTopup.id);
    expect(topupManual.pricingMode).toBe("manual");
    expect(topupManual.priceIdr).toBe(45000);

    await adminResetTopupPackageAutoController({
      runAdminTx: (fn) => withAdminContext(adminId, fn),
      set: {},
      session: { userId: adminId },
      params: { id: firstTopup.id },
    });
    const checkTopupReset: any = await adminGetFxAndPricingController({
      runAdminTx: (fn) => withAdminContext(adminId, fn),
      set: {},
    });
    const topupAuto = checkTopupReset.topupPackages.find((t: any) => t.id === firstTopup.id);
    expect(topupAuto.pricingMode).toBe("auto_fx");
    expect(topupAuto.manualPriceIdr).toBeNull();
  });

  it("3. adminListPaymentsController memuat payment_history lintas tenant di bawah RLS meseid_admin_ctx", async () => {
    const [adminUser] = await adminSql<{ id: string }[]>`
      SELECT id FROM users WHERE role = 'admin' LIMIT 1;
    `;
    const adminId = adminUser?.id || "00000000-0000-0000-0000-000000000001";

    const set: { status?: number | string } = {};
    const res: any = await adminListPaymentsController({
      runAdminTx: (fn) => withAdminContext(adminId, fn),
      query: { status: "all", page: "1", limit: "20" },
      set,
    });
    expect(set.status).toBeUndefined();
    expect(res.status).toBe("ok");
    expect(Array.isArray(res.items)).toBe(true);
    expect(typeof res.summary.totalPaidIdr).toBe("number");
  });
});
