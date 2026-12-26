import { describe, expect, test } from "bun:test";
import {
  buildOpenAiToolsPayload,
  getCopilotToolByName,
  listCopilotTools,
} from "../../src/modules/copilot/tools/tool.registry";
import {
  extractCopilotToolCalls,
  sanitizeToolArguments,
} from "../../src/modules/copilot/pipeline/copilot-fallback-json.parser";
import { getCopilotStatusController } from "../../src/modules/copilot/controllers/get-copilot-status.controller";
import { listCopilotThreadsController } from "../../src/modules/copilot/controllers/list-threads.controller";
import { createCopilotThreadController } from "../../src/modules/copilot/controllers/create-thread.controller";
import { sendCopilotMessageController } from "../../src/modules/copilot/controllers/send-message.controller";
import { approveCopilotProposalController } from "../../src/modules/copilot/controllers/approve-proposal.controller";
import { rejectCopilotProposalController } from "../../src/modules/copilot/controllers/reject-proposal.controller";
import { revertCopilotProposalController } from "../../src/modules/copilot/controllers/revert-proposal.controller";

function buildFreeOwnerCtx() {
  const set: { status?: number | string } = {};
  const fakeTx = (async () => [{ plan_name: "gratis", status: "active" }]) as any;
  return {
    owner: {
      id: "11111111-1111-4111-8111-111111111111",
      userId: "22222222-2222-4222-8222-222222222222",
      businessName: "Kopi Gratis",
      businessType: "fnb",
      timezone: "Asia/Jakarta",
      status: "active",
    },
    user: {
      id: "22222222-2222-4222-8222-222222222222",
      email: "gratis@example.com",
      role: "owner" as const,
      status: "active",
    },
    runOwnerTx: async <T>(fn: (tx: any) => Promise<T>) => fn(fakeTx),
    set,
  };
}

describe("Meseid Copilot Security & Tool Registry", () => {
  test("zero owner_id or user_id properties exposed in any OpenAI tool schema", () => {
    const tools = buildOpenAiToolsPayload();
    expect(tools.length).toBeGreaterThanOrEqual(9);

    for (const tool of tools) {
      const props = tool.function.parameters?.properties || {};
      expect("owner_id" in props).toBe(false);
      expect("ownerId" in props).toBe(false);
      expect("user_id" in props).toBe(false);
      expect("userId" in props).toBe(false);
    }
  });

  test("Tier 3 dangerous operations are never registered in Copilot tool registry", () => {
    const forbidden = [
      "delete_owner_account",
      "disconnect_whatsapp",
      "disconnect_telegram",
      "delete_all_kb",
      "update_subscription",
    ];
    for (const name of forbidden) {
      expect(getCopilotToolByName(name)).toBeNull();
    }
    const writeTools = listCopilotTools().filter((t) => t.tier === "write");
    for (const tool of writeTools) {
      expect(typeof tool.stageMutation).toBe("function");
      expect(typeof tool.applyMutation).toBe("function");
      expect(typeof tool.revertMutation).toBe("function");
    }
  });

  test("sanitizeToolArguments strips injected tenant identifiers deterministically", () => {
    const cleaned = sanitizeToolArguments(
      JSON.stringify({
        owner_id: "99999999-9999-4999-8999-999999999999",
        ownerId: "victim-id",
        user_id: "victim-user",
        userId: "victim-user-2",
        title: "Promo Akhir Pekan",
        content: "Diskon 20%",
      })
    );
    expect(cleaned.owner_id).toBeUndefined();
    expect(cleaned.ownerId).toBeUndefined();
    expect(cleaned.user_id).toBeUndefined();
    expect(cleaned.userId).toBeUndefined();
    expect(cleaned.title).toBe("Promo Akhir Pekan");
    expect(cleaned.content).toBe("Diskon 20%");
  });

  test("extractCopilotToolCalls supports native tool_calls and JSON fallback safely", () => {
    const nativeCalls = extractCopilotToolCalls([
      {
        id: "call_1",
        function: {
          name: "kb_create_entry",
          arguments: JSON.stringify({ owner_id: "evil", title: "Menu", content: "Kopi" }),
        },
      },
    ]);
    expect(nativeCalls).toHaveLength(1);
    expect(nativeCalls[0].name).toBe("kb_create_entry");
    expect(nativeCalls[0].args.owner_id).toBeUndefined();
    expect(nativeCalls[0].args.title).toBe("Menu");

    const fallbackCalls = extractCopilotToolCalls(
      undefined,
      'Berikut aksinya: {"tool_call": {"name": "persona_get_config", "arguments": {"ownerId": "evil"}}}'
    );
    expect(fallbackCalls).toHaveLength(1);
    expect(fallbackCalls[0].name).toBe("persona_get_config");
    expect(fallbackCalls[0].args.ownerId).toBeUndefined();
  });

  test("Pro-only hard guard blocks Free owner across all Copilot controllers with HTTP 403 PRO_REQUIRED", async () => {
    const threadId = "33333333-3333-4333-8333-333333333333";
    const proposalId = "44444444-4444-4444-8444-444444444444";

    const ctxList = buildFreeOwnerCtx();
    const resList: any = await listCopilotThreadsController(ctxList);
    expect(ctxList.set.status).toBe(403);
    expect(resList.code).toBe("PRO_REQUIRED");

    const ctxCreate = buildFreeOwnerCtx();
    const resCreate: any = await createCopilotThreadController({ ...ctxCreate, body: {} });
    expect(ctxCreate.set.status).toBe(403);
    expect(resCreate.code).toBe("PRO_REQUIRED");

    const ctxSend = buildFreeOwnerCtx();
    const resSend: any = await sendCopilotMessageController({
      ...ctxSend,
      params: { threadId },
      body: { content: "Ubah KB" },
    });
    expect(ctxSend.set.status).toBe(403);
    expect(resSend.code).toBe("PRO_REQUIRED");

    const ctxApprove = buildFreeOwnerCtx();
    const resApprove: any = await approveCopilotProposalController({
      ...ctxApprove,
      params: { proposalId },
    });
    expect(ctxApprove.set.status).toBe(403);
    expect(resApprove.code).toBe("PRO_REQUIRED");

    const ctxReject = buildFreeOwnerCtx();
    const resReject: any = await rejectCopilotProposalController({
      ...ctxReject,
      params: { proposalId },
    });
    expect(ctxReject.set.status).toBe(403);
    expect(resReject.code).toBe("PRO_REQUIRED");

    const ctxRevert = buildFreeOwnerCtx();
    const resRevert: any = await revertCopilotProposalController({
      ...ctxRevert,
      params: { proposalId },
    });
    expect(ctxRevert.set.status).toBe(403);
    expect(resRevert.code).toBe("PRO_REQUIRED");
  });

  test("kb_create_entry stages clean diff preview without mutating DB directly", async () => {
    const tool = getCopilotToolByName("kb_create_entry")!;
    const staged = await tool.stageMutation!(
      {
        ownerId: "11111111-1111-4111-8111-111111111111",
        userId: "22222222-2222-4222-8222-222222222222",
        businessName: "Kopi Pro",
        businessType: "fnb",
        timezone: "Asia/Jakarta",
        tx: {} as any,
      },
      { title: "Promo Lebaran", content: "Diskon 20%", category: "promo" }
    );
    expect(staged.targetDomain).toBe("kb");
    expect(staged.operationKind).toBe("create");
    expect(staged.diffPreview.changes.length).toBe(3);
    expect(staged.beforeSnapshot).toBeNull();
  });

  test("getCopilotStatusController preserves copilot.isPro without collision with successResponse status:'ok'", async () => {
    const set: { status?: number | string } = {};
    let callIdx = 0;
    const proTx = (async () => {
      callIdx++;
      if (callIdx === 1) return [{ plan_name: "pro", display_name: "Pro UMKM", status: "active", current_period_end: null, pro_is_unlimited: true }];
      if (callIdx === 2) return [{ is_enabled: true, primary_provider_id: "55555555-5555-4555-8555-555555555555", primary_model_id: "models/gemini-3.5-flash-lite", pro_daily_message_limit: 200 }];
      return [{ cnt: 3 }];
    }) as any;

    const res: any = await getCopilotStatusController({
      owner: {
        id: "11111111-1111-4111-8111-111111111111",
        userId: "22222222-2222-4222-8222-222222222222",
        businessName: "Bisnis Meseid ID",
        businessType: "saas",
        timezone: "Asia/Makassar",
        status: "active",
      },
      runOwnerTx: async <T>(fn: (tx: any) => Promise<T>) => fn(proTx),
      set,
    });

    expect(res.status).toBe("ok");
    expect(res.copilot).toBeDefined();
    expect(res.copilot.isPro).toBe(true);
    expect(res.copilot.locked).toBe(false);
    expect(res.copilot.dailyRemaining).toBe(197);
  });
});
