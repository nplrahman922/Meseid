import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { adminSql, withAdminContext } from "../../../src/db/client";
import { listAdminOwnersController } from "../../../src/modules/admin/controllers/list-admin-owners.controller";
import { getAdminOwnerDetailController } from "../../../src/modules/admin/controllers/get-admin-owner-detail.controller";
import { normalizeListOwnersQuery } from "../../../src/modules/admin/actions/list-admin-owners.action";
import { isValidUuid } from "../../../src/modules/admin/actions/get-admin-owner-detail.action";

describe("Admin Panel Kanal 2: Daftar Owner (Metadata-Only & RLS)", () => {
  it("1. Skema security google_connections & seluruh berkas backend daftar-owner mematuhi AGENTS.md (< 400 baris)", () => {
    const secPath = path.resolve(
      __dirname,
      "../../../src/db/schema/06_security/01_tenancy_and_finance_rls.sql"
    );
    expect(fs.existsSync(secPath)).toBe(true);
    const secSql = fs.readFileSync(secPath, "utf8");
    const secBody = secSql.replace(/--.*$/gm, "");
    expect(secBody).toContain("meseid_admin_ctx");
    expect(secBody).toContain("google_connections");
    expect(secBody).not.toContain("access_token_enc");
    expect(secBody).not.toContain("refresh_token_enc");

    const checked = [
      "../../../src/modules/admin/admin-owners.types.ts",
      "../../../src/modules/admin/actions/list-admin-owners.action.ts",
      "../../../src/modules/admin/actions/get-admin-owner-detail.action.ts",
      "../../../src/modules/admin/controllers/list-admin-owners.controller.ts",
      "../../../src/modules/admin/controllers/get-admin-owner-detail.controller.ts",
      "../../../src/modules/admin/index.ts",
      "../../../src/routes/admin.ts",
    ];
    for (const rel of checked) {
      const lines = fs.readFileSync(path.resolve(__dirname, rel), "utf8").split("\n").length;
      expect(lines).toBeLessThanOrEqual(400);
    }
  });

  it("2. normalizeListOwnersQuery & isValidUuid memvalidasi parameter dengan aman", () => {
    expect(
      normalizeListOwnersQuery({
        search: "  kopi  ",
        status: "suspended",
        plan: "pro_unlimited",
        sort: "credit_desc",
        page: "2",
        limit: "999",
      })
    ).toEqual({
      search: "kopi",
      status: "suspended",
      plan: "pro_unlimited",
      sort: "credit_desc",
      page: 2,
      limit: 100,
    });

    expect(normalizeListOwnersQuery({ status: "bad", plan: "bad", sort: "bad", page: "-5" })).toEqual(
      {
        search: "",
        status: "all",
        plan: "all",
        sort: "newest",
        page: 1,
        limit: 20,
      }
    );

    expect(isValidUuid("550e8400-e29b-41d4-a716-446655440000")).toBe(true);
    expect(isValidUuid("not-a-uuid")).toBe(false);
  });

  it("3. listAdminOwnersController berjalan di bawah RLS meseid_admin_ctx dengan filter & sort", async () => {
    const [adminUser] = await adminSql<{ id: string }[]>`
      SELECT id FROM users WHERE role = 'admin' LIMIT 1;
    `;
    const adminUserId = adminUser?.id || "00000000-0000-0000-0000-000000000001";

    const set: { status?: number | string } = {};
    const res: any = await listAdminOwnersController({
      runAdminTx: (fn) => withAdminContext(adminUserId, fn),
      set,
      query: { page: "1", limit: "20", sort: "newest" },
    });

    expect(set.status).toBeUndefined();
    expect(res.status).toBe("ok");
    expect(Array.isArray(res.items)).toBe(true);
    expect(res.fxRateIdr).toBeGreaterThan(0);
    expect(
      res.summary.freeOwners + res.summary.proSaldoOwners + res.summary.proUnlimitedOwners
    ).toBe(res.summary.totalOwners);
    expect(res.summary.activeOwners + res.summary.suspendedOwners).toBe(res.summary.totalOwners);

    // Uji sort & search filter jika ada minimal 1 owner
    if (res.items.length > 0) {
      const sample = res.items[0];
      expect(typeof sample.ownerId).toBe("string");
      expect(typeof sample.email).toBe("string");
      expect(["free", "pro_saldo", "pro_unlimited"]).toContain(sample.planTier);
      expect(["connected", "revoked", "error", "disconnected"]).toContain(sample.googleStatus);

      const searchSet: { status?: number | string } = {};
      const searchRes: any = await listAdminOwnersController({
        runAdminTx: (fn) => withAdminContext(adminUserId, fn),
        set: searchSet,
        query: { search: sample.email, sort: "usage_30d" },
      });
      expect(searchSet.status).toBeUndefined();
      expect(searchRes.items.some((x: any) => x.ownerId === sample.ownerId)).toBe(true);
    }
  });

  it("4. getAdminOwnerDetailController mengembalikan metadata lengkap, 400 untuk UUID invalid, dan 404 untuk UUID tak ada", async () => {
    const [adminUser] = await adminSql<{ id: string }[]>`
      SELECT id FROM users WHERE role = 'admin' LIMIT 1;
    `;
    const adminUserId = adminUser?.id || "00000000-0000-0000-0000-000000000001";

    // Invalid UUID -> 400
    const badSet: { status?: number | string } = {};
    await getAdminOwnerDetailController({
      runAdminTx: (fn) => withAdminContext(adminUserId, fn),
      params: { ownerId: "invalid-id" },
      set: badSet,
    });
    expect(badSet.status).toBe(400);

    // Unknown UUID -> 404
    const missSet: { status?: number | string } = {};
    await getAdminOwnerDetailController({
      runAdminTx: (fn) => withAdminContext(adminUserId, fn),
      params: { ownerId: "00000000-0000-0000-0000-000000000099" },
      set: missSet,
    });
    expect(missSet.status).toBe(404);

    // Valid owner -> 200
    const [firstOwner] = await adminSql<{ id: string }[]>`SELECT id FROM owners LIMIT 1;`;
    if (firstOwner?.id) {
      const okSet: { status?: number | string } = {};
      const detail: any = await getAdminOwnerDetailController({
        runAdminTx: (fn) => withAdminContext(adminUserId, fn),
        params: { ownerId: firstOwner.id },
        set: okSet,
      });

      expect(okSet.status).toBeUndefined();
      expect(detail.status).toBe("ok");
      expect(detail.owner.ownerId).toBe(firstOwner.id);
      expect(typeof detail.wallet.totalCreditUsd).toBe("number");
      expect(Array.isArray(detail.wallet.activeLots)).toBe(true);
      expect(Array.isArray(detail.channels)).toBe(true);
      expect(["connected", "revoked", "error", "disconnected"]).toContain(detail.google.status);
      expect(typeof detail.google.hasCalendarScope).toBe("boolean");
      expect(typeof detail.google.hasDriveScope).toBe("boolean");
      expect(Array.isArray(detail.recentPayments)).toBe(true);
    }
  });

  it("5. Zero-Knowledge Boundary: meseid_admin_ctx ditolak membaca token OAuth Google & isi chat", async () => {
    let googleTokenBlocked = false;
    try {
      await withAdminContext("00000000-0000-0000-0000-000000000001", async (tx) => {
        await tx`SELECT access_token_enc, refresh_token_enc FROM google_connections LIMIT 1;`;
      });
    } catch {
      googleTokenBlocked = true;
    }
    expect(googleTokenBlocked).toBe(true);

    let chatBlocked = false;
    try {
      await withAdminContext("00000000-0000-0000-0000-000000000001", async (tx) => {
        await tx`SELECT content FROM conversation_messages LIMIT 1;`;
      });
    } catch {
      chatBlocked = true;
    }
    expect(chatBlocked).toBe(true);
  });
});
