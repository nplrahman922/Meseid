import { Tx } from "../../../../db/client";
import { checkAiAllowanceAction } from "../../../billing/actions/check-ai-allowance.action";
import { ContextLoader } from "../../../chat/pipeline/context-loader";
import { OperatingHoursEvaluator } from "../../../chat/pipeline/operating-hours.evaluator";
import { PresetResolver } from "../../../chat/pipeline/preset-resolver";
import { DiscussionOrchestrator } from "../../../chat/pipeline/discussion-orchestrator";
import { resolveFinalReplyBubbles } from "../../../../adapters/ai/extractor/reply-bubbles.normalizer";

export interface SimulatePersonaChatInput {
  persona: "assistant" | "admin";
  message: string;
  sub_persona_id?: string | null;
}

export interface SimulatePersonaChatResult {
  reply_text: string;
  reply_bubbles?: string[];
  model_name: string;
  model_id: string;
  persona: "assistant" | "admin";
  bot_name: string;
  sub_persona_id?: string | null;
  sub_persona_name?: string | null;
}

/**
 * Menjalankan simulasi chat AI secara nyata untuk pratinjau persona
 * tanpa menyimpan pesan ke histori chat publik atau mengirim via WhatsApp.
 *
 * PENTING: Pembacaan DB dan cek kuota (`checkAiAllowanceAction`) dijalankan dalam transaksi singkat terpisah
 * agar lock baris `credit_wallets` sudah dilepas sebelum `DiscussionOrchestrator` memanggil LLM & mencatat usage
 * (mencegah self-deadlock PostgreSQL).
 */
export async function simulatePersonaChat(
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>,
  ownerId: string,
  userId: string,
  input: SimulatePersonaChatInput
): Promise<SimulatePersonaChatResult> {
  // 1. Ambil data pemilik usaha + validasi sub_persona_id bila diberikan (transaksi singkat, langsung commit)
  const { owner, effectivePersona } = await runOwnerTx(async (tx) => {
    const [row] = await tx<{
      business_name: string;
      business_type: string;
      timezone: string | null;
    }[]>`
      SELECT business_name, business_type, timezone
      FROM owners
      WHERE id = ${ownerId}::uuid
      LIMIT 1;
    `;
    let resolvedPersona: "assistant" | "admin" = input.persona;
    if (input.sub_persona_id?.trim()) {
      const [sub] = await tx<{ parent_persona: "assistant" | "admin" }[]>`
        SELECT parent_persona
        FROM sub_personas
        WHERE owner_id = ${ownerId}::uuid
          AND id = ${input.sub_persona_id.trim()}::uuid
        LIMIT 1;
      `;
      if (sub?.parent_persona) {
        resolvedPersona = sub.parent_persona;
      }
    }
    return { owner: row || null, effectivePersona: resolvedPersona };
  });

  const isOwner = effectivePersona === "assistant";
  const businessName = owner?.business_name || "Bisnis Kami";
  const businessType = owner?.business_type || "usaha";
  const ownerTimezone = owner?.timezone || "Asia/Jakarta";

  // 2. Muat konteks persona, bahasa, dan basis pengetahuan terdaftar (termasuk sub-persona & business_hours)
  const chatContext = await ContextLoader.loadChatContext(
    {
      owner_id: ownerId,
      user_id: userId,
      business_name: businessName,
      business_type: businessType,
      owner_timezone: ownerTimezone,
      owner_status: "active",
    },
    isOwner,
    {
      channel: "web",
      userMessage: input.message,
      subPersonaId: input.sub_persona_id ?? null,
    }
  );

  let knowledgeBaseContext = chatContext.knowledgeBaseContext || "";
  if (effectivePersona === "admin") {
    const hoursStatus = await OperatingHoursEvaluator.evaluate(ownerId, false, "admin");
    if (hoursStatus.isClosed && hoursStatus.reason) {
      knowledgeBaseContext =
        `[STATUS OPERASIONAL SAAT SIMULASI]: Saat ini toko sedang TUTUP (${hoursStatus.reason}). Namun jika pemilik/penguji bertanya jadwal jam buka toko, tetap sebutkan jadwal resmi dari JAM OPERASIONAL RESMI TOKO.\n\n` +
        knowledgeBaseContext;
    }
  }

  // 3. Resolusi preset model AI aktif + cek batas kuota Free/Pro (transaksi singkat, langsung commit & lepas lock)
  const preset = await PresetResolver.resolveRuntimePreset(ownerId, effectivePersona);
  const botName =
    chatContext.botName || (isOwner ? "Asisten Bisnis" : "Admin Toko");

  const allowance = await runOwnerTx((tx) =>
    checkAiAllowanceAction(tx, ownerId, {
      isPaidModel: preset.tier_required === "pro",
      isOwner: true,
    })
  );
  if (!allowance.allowed && allowance.blockReply) {
    return {
      reply_text: allowance.blockReply,
      model_name: preset.display_name,
      model_id: preset.model_id,
      persona: effectivePersona,
      bot_name: botName,
      sub_persona_id: chatContext.subPersonaId ?? null,
      sub_persona_name: chatContext.subPersonaName ?? null,
    };
  }

  // 4. Eksekusi pemanggilan AI nyata melalui DiscussionOrchestrator (DI LUAR transaksi DB aktif)
  const result = await DiscussionOrchestrator.executeDiscussionLoop({
    userMessage: input.message,
    persona: effectivePersona,
    owner: {
      owner_id: ownerId,
      business_name: businessName,
      business_type: businessType,
      owner_timezone: ownerTimezone,
    },
    chatContext: {
      botName,
      knowledgeBaseContext,
      customPersonaPrompt: chatContext.customPersonaPrompt || "",
      responseLanguage: chatContext.responseLanguage,
      hasKbMedia: chatContext.hasKbMedia,
      multiBubbleReplyEnabled: chatContext.multiBubbleReplyEnabled,
      scopeMode: chatContext.scopeMode,
    },
    memory: {
      recentTurns: [],
    },
    effectiveModel: preset.model_id,
    requestId: `sim-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    preset,
  });

  const replyBubbles = resolveFinalReplyBubbles({
    enabled: chatContext.multiBubbleReplyEnabled !== false,
    isGroup: false,
    persona: effectivePersona,
    rawBubbles: result.aiResult?.reply_bubbles,
    finalReply: result.reply,
    styleBubble: (t) => t,
  });

  return {
    reply_text: result.reply,
    ...(replyBubbles && replyBubbles.length > 1 ? { reply_bubbles: replyBubbles } : {}),
    model_name: preset.display_name,
    model_id: preset.model_id,
    persona: effectivePersona,
    bot_name: botName,
    sub_persona_id: chatContext.subPersonaId ?? null,
    sub_persona_name: chatContext.subPersonaName ?? null,
  };
}
