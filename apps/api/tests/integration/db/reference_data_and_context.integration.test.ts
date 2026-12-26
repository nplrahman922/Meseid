import { describe, it, expect } from "bun:test";
import { adminSql, withContext } from "../../../src/db/client";

describe("Reference Data Check & withContext Helper Integration Suite", () => {
  it("Reference-data check: plans, default account template, ai_providers & ai_model_presets exist after migrate", async () => {
    // 1. Verify plans exist in modular schema
    const plans = await adminSql<{ name: string; price: string }[]>`
      SELECT name, price FROM plans ORDER BY name;
    `;
    expect(plans.length).toBeGreaterThanOrEqual(2);
    const gratis = plans.find((p) => p.name === "gratis");
    const pro = plans.find((p) => p.name === "pro");
    expect(gratis).toBeDefined();
    expect(pro).toBeDefined();

    // 2. Verify default_accounts_template exists with COA templates across all business types
    const templates = await adminSql<{ business_type: string; count: string }[]>`
      SELECT business_type, count(*)::text as count
      FROM default_accounts_template
      GROUP BY business_type;
    `;
    expect(templates.length).toBeGreaterThanOrEqual(4);
    const types = templates.map((t) => t.business_type);
    expect(types).toContain("kuliner");
    expect(types).toContain("toko");
    expect(types).toContain("jasa");
    expect(types).toContain("lainnya");

    // 3. Verify Pure DB AI tables (ai_providers & ai_model_presets) exist with required schema
    const presetColumns = await adminSql<{ column_name: string }[]>`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'ai_model_presets';
    `;
    const presetColNames = presetColumns.map((c) => c.column_name);
    expect(presetColNames).toContain("preset_code");
    expect(presetColNames).toContain("model_id");
    expect(presetColNames).toContain("tier_required");
    expect(presetColNames).toContain("is_active");

    const providerColumns = await adminSql<{ column_name: string }[]>`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'ai_providers';
    `;
    const providerColNames = providerColumns.map((c) => c.column_name);
    expect(providerColNames).toContain("slug");
    expect(providerColNames).toContain("base_url");
    expect(providerColNames).toContain("is_active");
  });

  describe("withContext({ role, ownerId, userId }, fn) Unified Helper", () => {
    it("withContext with role 'owner' sets owner context and session GUCs", async () => {
      const dummyOwnerId = "00000000-0000-0000-0000-000000000011";
      const dummyUserId = "00000000-0000-0000-0000-000000000010";

      const res = await withContext(
        { role: "owner", ownerId: dummyOwnerId, userId: dummyUserId },
        async (tx) => {
          const [row] = await tx<{
            role: string;
            app_owner: string;
            app_user: string;
          }[]>`
            SELECT 
              current_setting('role', true) as role,
              current_setting('app.owner_id', true) as app_owner,
              current_setting('app.user_id', true) as app_user;
          `;
          return row;
        }
      );

      expect(res.role).toBe("meseid_owner_ctx");
      expect(res.app_owner).toBe(dummyOwnerId);
      expect(res.app_user).toBe(dummyUserId);
    });

    it("withContext with role 'admin' sets admin context and clears owner_id", async () => {
      const dummyAdminId = "00000000-0000-0000-0000-000000000001";

      const res = await withContext(
        { role: "admin", userId: dummyAdminId },
        async (tx) => {
          const [row] = await tx<{
            role: string;
            app_owner: string;
            app_user: string;
          }[]>`
            SELECT 
              current_setting('role', true) as role,
              current_setting('app.owner_id', true) as app_owner,
              current_setting('app.user_id', true) as app_user;
          `;
          return row;
        }
      );

      expect(res.role).toBe("meseid_admin_ctx");
      expect(res.app_user).toBe(dummyAdminId);
      expect(res.app_owner).toBe("");
    });

    it("withContext with role 'system' sets system context and clears user/owner", async () => {
      const res = await withContext({ role: "system" }, async (tx) => {
        const [row] = await tx<{
          role: string;
          app_owner: string;
          app_user: string;
        }[]>`
          SELECT 
            current_setting('role', true) as role,
            current_setting('app.owner_id', true) as app_owner,
            current_setting('app.user_id', true) as app_user;
        `;
        return row;
      });

      expect(res.role).toBe("meseid_system_ctx");
      expect(res.app_owner).toBe("");
      expect(res.app_user).toBe("");
    });
  });
});
