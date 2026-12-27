import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "bun:test";
import {
  buildOpenAiToolsPayload,
  getCopilotToolByName,
  listCopilotTools,
} from "../../src/modules/copilot/tools/tool.registry";

const OWNER_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";

function makeCtx(tx: any) {
  return {
    ownerId: OWNER_ID,
    userId: USER_ID,
    businessName: "Bisnis Meseid ID",
    businessType: "saas",
    timezone: "Asia/Makassar",
    tx,
  };
}

function collectTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectTsFiles(full));
    else if (entry.name.endsWith(".ts")) out.push(full);
  }
  return out;
}

describe("Copilot Fase 1 Tools Expansion & Guardrails", () => {
  test("registers all core & expansion tools cleanly and obeys < 400 lines per file", () => {
    const tools = listCopilotTools();
    expect(tools.length).toBeGreaterThanOrEqual(22);

    const names = tools.map((t) => t.name);
    expect(names).toContain("moderation_get_config");
    expect(names).toContain("moderation_update_config");
    expect(names).toContain("moderation_reset_strike");
    expect(names).toContain("kanal_get_access_overview");
    expect(names).toContain("kanal_upsert_access_rule");
    expect(names).toContain("kanal_update_global_access");
    expect(names).toContain("ai_model_list_available");
    expect(names).toContain("ai_model_update_selection");

    // Hard Deny: zero critical/destructive tools registered
    for (const payload of buildOpenAiToolsPayload()) {
      const fnName = payload.function.name;
      expect(fnName).not.toMatch(/delete_account|disconnect|billing|midtrans|subscription|drop|truncate/i);
    }

    const copilotSrcDir = path.resolve(__dirname, "../../src/modules/copilot");
    for (const file of collectTsFiles(copilotSrcDir)) {
      const lines = fs.readFileSync(file, "utf-8").split(/\r?\n/).length;
      expect(lines).toBeLessThanOrEqual(400);
    }
  });

  test("moderation_update_config toggles profanity blocking and merges banned_words cleanly", async () => {
    const fakeTx = (async () => [
      {
        id: "cfg-1",
        owner_id: OWNER_ID,
        group_moderation_enabled: true,
        group_moderation_mode: "smart_ai",
        group_moderation_instructions: null,
        banned_words: ["kasar1", "kasar2"],
        assistant_persona_prompt: null,
        admin_persona_prompt: null,
      },
    ]) as any;

    const tool = getCopilotToolByName("moderation_update_config")!;
    const staged = await tool.stageMutation!(makeCtx(fakeTx), {
      groupModerationEnabled: false,
      addBannedWords: ["spamlink"],
      removeBannedWords: ["kasar1"],
    });

    expect(staged.targetDomain).toBe("kanal");
    expect(staged.sanitizedArgs.group_moderation_enabled).toBe(false);
    expect(staged.sanitizedArgs.banned_words).toEqual(["kasar2", "spamlink"]);
    expect(staged.beforeSnapshot?.group_moderation_enabled).toBe(true);
    expect(staged.beforeSnapshot?.banned_words).toEqual(["kasar1", "kasar2"]);
    expect(staged.diffPreview.changes.length).toBe(2);
  });

  test("kanal_upsert_access_rule normalizes WA number, flags sensitive assistant grant, and blocks owner self-block", async () => {
    let queryCount = 0;
    const makeKanalTx = (ownerPhone = "628111111111") => {
      queryCount = 0;
      return (async () => {
        queryCount++;
        // 1: bot_configs, 2: owners, 3: channel_access_rules, 4: owners phone check
        if (queryCount === 1) return [{ customer_access_mode: "open", allowed_contacts: [] }];
        if (queryCount === 2) return [{ phone: ownerPhone }];
        if (queryCount === 3) return [];
        return [{ phone: ownerPhone }];
      }) as any;
    };

    const tool = getCopilotToolByName("kanal_upsert_access_rule")!;

    // 1. Block regular WA customer number with 08xx normalization
    const stagedBlock = await tool.stageMutation!(makeCtx(makeKanalTx()), {
      channel: "whatsapp",
      targetType: "number",
      targetId: "0812-3456-7890",
      status: "blocked",
      customLabel: "Spammer",
    });
    expect(stagedBlock.sanitizedArgs.target_id).toBe("6281234567890");
    expect(stagedBlock.sanitizedArgs.status).toBe("blocked");
    expect(stagedBlock.diffPreview.riskLevel).toBe("standard");

    // 2. Grant internal Assistant/Admin privileges -> Level 2 sensitive warning banner
    const stagedAssistant = await tool.stageMutation!(makeCtx(makeKanalTx()), {
      channel: "whatsapp",
      targetType: "number",
      targetId: "0819-9988-7766",
      status: "active",
      personaMode: "assistant",
      targetName: "Budi Admin",
    });
    expect(stagedAssistant.sanitizedArgs.target_id).toBe("6281999887766");
    expect(stagedAssistant.sanitizedArgs.persona_mode).toBe("assistant");
    expect(stagedAssistant.diffPreview.riskLevel).toBe("sensitive");
    expect(stagedAssistant.diffPreview.riskNotice).toContain("Perubahan Akses Sensitif");

    // 3. Attempting to block owner's primary WA phone MUST fail
    let blockedErr: Error | null = null;
    try {
      await tool.stageMutation!(makeCtx(makeKanalTx("081111111111")), {
        channel: "whatsapp",
        targetType: "number",
        targetId: "0811-1111-1111",
        status: "blocked",
      });
    } catch (e: any) {
      blockedErr = e;
    }
    expect(blockedErr).not.toBeNull();
    expect(blockedErr?.message).toContain("dilindungi");
  });

  test("kanal_update_global_access marks whitelist and auto-reply pause as Level 2 sensitive", async () => {
    const fakeTx = (async () => [
      {
        id: "cfg-1",
        owner_id: OWNER_ID,
        customer_access_mode: "open",
        auto_reply_enabled: true,
        assistant_persona_prompt: null,
        admin_persona_prompt: null,
      },
    ]) as any;

    const tool = getCopilotToolByName("kanal_update_global_access")!;
    const staged = await tool.stageMutation!(makeCtx(fakeTx), {
      globalAccessMode: "whitelist",
      autoReplyEnabled: false,
    });
    expect(staged.diffPreview.riskLevel).toBe("sensitive");
    expect(staged.sanitizedArgs.customer_access_mode).toBe("whitelist");
    expect(staged.sanitizedArgs.auto_reply_enabled).toBe(false);
    expect(staged.beforeSnapshot?.customer_access_mode).toBe("open");
    expect(staged.beforeSnapshot?.auto_reply_enabled).toBe(true);
  });

  test("ai_model_update_selection validates active preset and stages model swap cleanly", async () => {
    let callIdx = 0;
    const fakeTx = (async () => {
      callIdx++;
      // 1: getPersonalisasi
      if (callIdx === 1) {
        return [
          {
            id: "cfg-1",
            owner_id: OWNER_ID,
            admin_model_id: "models/gemini-3.5-flash-lite",
            assistant_model_id: "models/gemini-3.5-flash-lite",
            selected_model_id: "models/gemini-3.5-flash-lite",
            assistant_persona_prompt: null,
            admin_persona_prompt: null,
          },
        ];
      }
      // 2: ai_model_presets lookup inside validatePresetTierAccessAction
      if (callIdx === 2) {
        return [
          {
            id: "preset-1",
            preset_code: "gemini-pro-fast",
            display_name: "Gemini 3.8 Flash",
            badge: "PRO",
            description: "Cepat & akurat",
            tier_required: "pro",
            model_id: "google/gemini-3.8-flash",
            fallback_model_id: null,
            temperature: 0.4,
            max_tokens: 4096,
            confidence_threshold: 0.65,
            system_prompt_style: "strict_json",
            strip_thinking_tags: true,
            supports_vision: true,
            supports_audio: true,
            supports_web_search: false,
            supports_reasoning: true,
            score: 95,
            extra_params: {},
            is_active: true,
            priority_order: 1,
          },
        ];
      }
      // 3: getOwnerSubscriptionTierAction
      if (callIdx === 3) {
        return [{ plan_name: "pro", display_name: "Pro UMKM", status: "active", current_period_end: null, pro_is_unlimited: true }];
      }
      // 4+: syncWalletSnapshotAction (pro_is_unlimited -> creditExhausted false)
      return [{ pro_is_unlimited: true, credit_balance_usd: 5, free_weekly_quota_usd: 0.035, daily_limit_usd: 0.01, plan_name: "pro", status: "active", total_usd: 0 }];
    }) as any;

    const tool = getCopilotToolByName("ai_model_update_selection")!;
    const staged = await tool.stageMutation!(makeCtx(fakeTx), {
      customerBotModel: "gemini-pro-fast",
    });

    expect(staged.targetDomain).toBe("persona");
    expect(staged.sanitizedArgs.admin_model_id).toBe("google/gemini-3.8-flash");
    expect(staged.beforeSnapshot?.admin_model_id).toBe("models/gemini-3.5-flash-lite");
    expect(staged.diffPreview.changes[0].after).toContain("Gemini 3.8 Flash");
  });
});
