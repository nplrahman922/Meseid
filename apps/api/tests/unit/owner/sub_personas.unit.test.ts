import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { resolveEffectivePersonaConfig } from "../../../src/modules/chat/pipeline/effective-persona.resolver";
import { CustomerScopeChecker } from "../../../src/modules/chat/customer-scope.checker";
import { assemblePersonaFactorTree } from "../../../src/modules/owner/personalisasi/sub-personas/helpers/factor-tree.assembler";
import { createSubPersonaAction } from "../../../src/modules/owner/personalisasi/sub-personas/actions/create-sub-persona.action";
import { syncSubPersonaKbAction } from "../../../src/modules/owner/personalisasi/sub-personas/actions/sync-sub-persona-kb.action";
import { assignTargetsToSubPersonaAction } from "../../../src/modules/owner/personalisasi/sub-personas/actions/assign-targets-to-sub-persona.action";
import { listCopilotTools } from "../../../src/modules/copilot/tools/tool.registry";
import type { SubPersonaRecord } from "../../../src/modules/owner/personalisasi/sub-personas/sub-persona.types";

const OWNER_ID = "11111111-1111-4111-8111-111111111111";

function makeSub(overrides: Partial<SubPersonaRecord> = {}): SubPersonaRecord {
  return {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    owner_id: OWNER_ID,
    parent_persona: "assistant",
    parent_sub_persona_id: null,
    name: "Grup Main Game",
    description: "Mabar squad",
    bot_name_override: "Bot Squad",
    speaking_styles: ["Santai", "Singkat"],
    custom_rules: ["Jangan bahas toko"],
    compiled_persona_prompt: null,
    language_override: "Santai",
    kb_inheritance_mode: "custom_only",
    override_multi_bubble: false,
    override_operating_hours: false,
    override_finance_mcp: false,
    override_booking: false,
    override_followup: false,
    override_moderation: false,
    scope_mode: "flexible_general",
    is_active: true,
    sort_order: 0,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

describe("Sub-Persona 2 Induk & Factor Tree (Security, Runtime, Schema)", () => {
  test("migrasi 007_sub_personas.sql memiliki RLS penuh, anti-finance di admin, dan ON DELETE SET NULL", () => {
    const sqlPath = path.resolve(
      __dirname,
      "../../../src/db/schema/migrations/007_sub_personas.sql"
    );
    const sql = fs.readFileSync(sqlPath, "utf-8");

    expect(sql).toContain("CREATE TABLE IF NOT EXISTS sub_personas");
    expect(sql).toContain("CHECK (parent_persona IN ('assistant', 'admin'))");
    expect(sql).toContain("chk_sub_personas_admin_no_finance");
    expect(sql).toContain("util_create_owner_policy('sub_personas'::regclass)");
    expect(sql).toContain("util_create_owner_policy('sub_persona_kb_links'::regclass)");
    expect(sql).toContain("util_create_owner_policy('sub_persona_sheet_links'::regclass)");
    expect(sql).toContain("REFERENCES sub_personas(id) ON DELETE SET NULL");
    expect(sql).toContain("visibility_scope text NOT NULL DEFAULT 'root'");
  });

  test("resolveEffectivePersonaConfig memisahkan mode Mandiri vs Gabung dan fail-closed Finance MCP", () => {
    const rootCfg = {
      assistant_bot_name: "Asisten Bisnis",
      assistant_persona_prompt: "Aturan Induk Owner",
      assistant_language: "auto",
      admin_bot_name: "Admin Toko",
      admin_persona_prompt: "Aturan Induk Toko",
      admin_language: "id",
      multi_bubble_reply_enabled: true,
      group_moderation_enabled: true,
      booking_enabled: true,
    };

    // 1. Tanpa sub-persona -> fallback identik ke induk
    const plainAdmin = resolveEffectivePersonaConfig({
      persona: "admin",
      rootConfig: rootCfg,
      subPersona: null,
    });
    expect(plainAdmin.botName).toBe("Admin Toko");
    expect(plainAdmin.financeMcpEnabled).toBe(false);
    expect(plainAdmin.scopeMode).toBe("business_only");
    expect(plainAdmin.kbInheritanceMode).toBe("inherit_plus_custom");

    // 2. Grup Main Game (Owner -> Mandiri): lepas prompt induk, Finance MCP OFF
    const gameSub = resolveEffectivePersonaConfig({
      persona: "assistant",
      rootConfig: rootCfg,
      subPersona: makeSub({
        parent_persona: "assistant",
        kb_inheritance_mode: "custom_only",
        override_finance_mcp: false,
      }),
    });
    expect(gameSub.botName).toBe("Bot Squad");
    expect(gameSub.customPersonaPrompt).not.toContain("Aturan Induk Owner");
    expect(gameSub.customPersonaPrompt).toContain("Mode Mandiri");
    expect(gameSub.financeMcpEnabled).toBe(false);
    expect(gameSub.operatingHoursEnabled).toBe(false);

    // 3. Reseller VIP (Admin -> Gabung): gabung prompt induk + cabang, Finance MCP tetap dipaksa false
    const resellerSub = resolveEffectivePersonaConfig({
      persona: "admin",
      rootConfig: rootCfg,
      subPersona: makeSub({
        parent_persona: "admin",
        name: "Reseller VIP",
        bot_name_override: "Admin Partner",
        kb_inheritance_mode: "inherit_plus_custom",
        override_finance_mcp: true, // bahkan bila dipaksa true, resolver tetap fail-closed false!
        scope_mode: "inherit",
      }),
    });
    expect(resellerSub.botName).toBe("Admin Partner");
    expect(resellerSub.customPersonaPrompt).toContain("Aturan Induk Toko");
    expect(resellerSub.customPersonaPrompt).toContain("Reseller VIP");
    expect(resellerSub.financeMcpEnabled).toBe(false);
  });

  test("CustomerScopeChecker menghormati scopeMode flexible_general namun tetap tegas pada business_only", () => {
    const blocked = CustomerScopeChecker.check(
      {
        userMessage: "buatkan pantun lucu dong kak",
        draftReply: "Jalan-jalan ke kota lama...",
        persona: "admin",
        businessName: "Toko Meseid",
        scopeMode: "business_only",
      },
      "mock-judge"
    );
    expect(blocked).not.toBeNull();
    expect(blocked?.violationType).toBe("inappropriate");

    const allowed = CustomerScopeChecker.check(
      {
        userMessage: "buatkan pantun lucu dong kak",
        draftReply: "Jalan-jalan ke kota lama...",
        persona: "admin",
        businessName: "Toko Meseid",
        scopeMode: "flexible_general",
      },
      "mock-judge"
    );
    expect(allowed).toBeNull();
  });

  test("assemblePersonaFactorTree memisahkan tepat 2 induk, cabang sub-persona, dan direct_targets", () => {
    const subA = { ...makeSub({ id: "sub-1", parent_persona: "assistant", name: "Grup Admin" }), kb_ids: ["kb-1"], sheet_source_ids: [], target_count: 0 };
    const subB = { ...makeSub({ id: "sub-2", parent_persona: "admin", name: "Reseller" }), kb_ids: [], sheet_source_ids: ["sh-1"], target_count: 0 };

    const tree = assemblePersonaFactorTree({
      businessName: "Akademi Arsitek",
      businessType: "jasa",
      tier: "pro",
      perRootLimit: 50,
      assistantBotName: "Asisten Bisnis",
      assistantLanguage: "auto",
      adminBotName: "Admin Toko",
      adminLanguage: "auto",
      assistantRootKbCount: 8,
      assistantRootSheetCount: 1,
      adminRootKbCount: 5,
      adminRootSheetCount: 1,
      subPersonas: [subA, subB],
      targets: [
        { id: "r1", channel: "whatsapp", target_type: "group", target_id: "g1@g.us", target_name: "Tim CS", custom_label: null, status: "active", persona_mode: "assistant", sub_persona_id: "sub-1", is_owner: false },
        { id: "r2", channel: "whatsapp", target_type: "number", target_id: "628111", target_name: "Owner", custom_label: null, status: "active", persona_mode: "assistant", sub_persona_id: null, is_owner: true },
        { id: "r3", channel: "telegram", target_type: "number", target_id: "999", target_name: "Budi", custom_label: null, status: "active", persona_mode: "admin", sub_persona_id: null, is_owner: false },
      ],
    });

    expect(tree.roots.assistant.sub_personas.length).toBe(1);
    expect(tree.roots.assistant.sub_personas[0]?.targets.length).toBe(1);
    expect(tree.roots.assistant.direct_targets.length).toBe(1);
    expect(tree.roots.admin.sub_personas.length).toBe(1);
    expect(tree.roots.admin.direct_targets.length).toBe(1);
  });

  test("anti-escalation: tolak finance MCP di admin, tolak KB internal di admin, dan lindungi kontak owner", async () => {
    const dummyTx = (async () => []) as any;

    await expect(
      createSubPersonaAction(dummyTx, OWNER_ID, {
        parent_persona: "admin",
        name: "Admin Curang",
        override_finance_mcp: true,
      })
    ).rejects.toThrow(/Keuangan MCP/i);

    let step = 0;
    const kbSyncTx = (async () => {
      step++;
      if (step === 1) return [{ id: "sub-admin", parent_persona: "admin" }];
      return [{ id: "kb-secret", is_internal: true }];
    }) as any;
    await expect(
      syncSubPersonaKbAction(kbSyncTx, OWNER_ID, "sub-admin", { kb_ids: ["kb-secret"] })
    ).rejects.toThrow(/Internal/i);

    let assignStep = 0;
    const ownerProtectTx = (async () => {
      assignStep++;
      if (assignStep === 1) return [{ id: "sub-admin", parent_persona: "admin" }];
      if (assignStep === 2) return [{ phone: "628111111111" }];
      if (assignStep === 3) return [{ allowed_contacts: [] }];
      return [
        {
          id: "rule-owner",
          channel: "whatsapp",
          target_type: "number",
          target_id: "628111111111",
        },
      ];
    }) as any;
    await expect(
      assignTargetsToSubPersonaAction(ownerProtectTx, OWNER_ID, "sub-admin", {
        access_rule_ids: ["rule-owner"],
      })
    ).rejects.toThrow(/Kontak utama pemilik/i);
  });

  test("seluruh 5 tool sub_persona_* terdaftar di Copilot/MCP & semua file baru patuh <= 400 baris", () => {
    const names = listCopilotTools().map((t) => t.name);
    expect(names).toContain("sub_persona_list");
    expect(names).toContain("sub_persona_create");
    expect(names).toContain("sub_persona_update");
    expect(names).toContain("sub_persona_assign_targets");
    expect(names).toContain("sub_persona_sync_kb");

    const subDir = path.resolve(
      __dirname,
      "../../../src/modules/owner/personalisasi/sub-personas"
    );
    const walkTs = (d: string): string[] => {
      const out: string[] = [];
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, e.name);
        if (e.isDirectory()) out.push(...walkTs(full));
        else if (e.name.endsWith(".ts")) out.push(full);
      }
      return out;
    };
    for (const file of walkTs(subDir)) {
      const lineCount = fs.readFileSync(file, "utf-8").split(/\r?\n/).length;
      expect(lineCount).toBeLessThanOrEqual(400);
    }
  });
});
