import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { adminSql, withAdminContext } from "../../../src/db/client";
import { getAdminOverviewController } from "../../../src/modules/admin/controllers/get-admin-overview.controller";
import { normalizeAdminOverviewPeriod } from "../../../src/modules/admin/actions/get-admin-overview-metrics.action";

describe("Admin Panel Kanal 1: Ringkasan Operasional (Metadata-Only)", () => {
  it("1. Skema grant token_usage_logs & seluruh berkas modul admin ringkasan mematuhi AGENTS.md (< 400 baris)", () => {
    const secPath = path.resolve(
      __dirname,
      "../../../src/db/schema/06_security/02_billing_ai_ops_rls.sql"
    );
    expect(fs.existsSync(secPath)).toBe(true);
    const secSql = fs.readFileSync(secPath, "utf8");
    expect(secSql).toContain("provider_cost_usd");
    expect(secSql).toContain("billed_cost_usd");
    expect(secSql).toContain("meseid_admin_ctx");

    const checked = [
      "../../../src/modules/admin/admin-overview.types.ts",
      "../../../src/modules/admin/actions/get-admin-overview-metrics.action.ts",
      "../../../src/modules/admin/actions/get-admin-services-health.action.ts",
      "../../../src/modules/admin/controllers/get-admin-overview.controller.ts",
      "../../../src/modules/admin/admin.controller.ts",
      "../../../src/routes/admin.ts",
    ];
    for (const rel of checked) {
      const lines = fs.readFileSync(path.resolve(__dirname, rel), "utf8").split("\n").length;
      expect(lines).toBeLessThanOrEqual(400);
    }
  });

  it("2. normalizeAdminOverviewPeriod memvalidasi periode yang didukung", () => {
    expect(normalizeAdminOverviewPeriod("today")).toBe("today");
    expect(normalizeAdminOverviewPeriod("7d")).toBe("7d");
    expect(normalizeAdminOverviewPeriod("30d")).toBe("30d");
    expect(normalizeAdminOverviewPeriod("month")).toBe("month");
    expect(normalizeAdminOverviewPeriod("invalid")).toBe("today");
    expect(normalizeAdminOverviewPeriod(undefined)).toBe("today");
  });

  it("3. getAdminOverviewController berjalan penuh di bawah RLS meseid_admin_ctx untuk semua periode", async () => {
    const [adminUser] = await adminSql<{ id: string }[]>`
      SELECT id FROM users WHERE role = 'admin' LIMIT 1;
    `;
    const adminUserId = adminUser?.id || "00000000-0000-0000-0000-000000000001";

    for (const period of ["today", "7d", "30d", "month"] as const) {
      const set: { status?: number | string } = {};
      const res: any = await getAdminOverviewController({
        runAdminTx: (fn) => withAdminContext(adminUserId, fn),
        set,
        query: { period },
      });

      expect(set.status).toBeUndefined();
      expect(res.status).toBe("ok");
      expect(res.period.key).toBe(period);

      // Backward compatibility stats.users & stats.owners
      expect(typeof res.stats.users).toBe("number");
      expect(typeof res.stats.owners).toBe("number");
      expect(
        res.stats.freeOwners + res.stats.proSaldoOwners + res.stats.proUnlimitedOwners
      ).toBe(res.stats.owners);

      expect(res.channels.whatsappTotal).toBe(
        res.channels.whatsappConnected + res.channels.whatsappDisconnected
      );
      expect(res.channels.telegramTotal).toBe(
        res.channels.telegramConnected + res.channels.telegramDisconnected
      );

      expect(typeof res.ai.providerCostUsd).toBe("number");
      expect(typeof res.ai.billedCostUsd).toBe("number");
      expect(typeof res.ai.marginUsd).toBe("number");
      expect(Array.isArray(res.ai.topModels)).toBe(true);
      expect(Array.isArray(res.ai.dailyTrend)).toBe(true);

      expect(typeof res.revenue.grossIdr).toBe("number");
      expect(Array.isArray(res.health.errors24hByComponent)).toBe(true);
      expect(Array.isArray(res.health.recentOpenAlerts)).toBe(true);

      expect(["healthy", "degraded"]).toContain(res.services.database.status);
      expect(typeof res.services.fxRateIdr).toBe("number");
      expect(res.services.fxRateIdr).toBeGreaterThan(0);
    }
  });

  it("4. Zero-Knowledge Boundary: meseid_admin_ctx tetap ditolak membaca conversation_messages", async () => {
    let blocked = false;
    try {
      await withAdminContext("00000000-0000-0000-0000-000000000001", async (tx) => {
        await tx`SELECT id FROM conversation_messages LIMIT 1;`;
      });
    } catch {
      blocked = true;
    }
    expect(blocked).toBe(true);
  });
});
