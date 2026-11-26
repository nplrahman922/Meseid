import { Tx } from "../../../../db/client";
import { checkAiAllowanceAction } from "../../../billing/actions/check-ai-allowance.action";
import { ContextLoader } from "../../../chat/pipeline/context-loader";
import { OperatingHoursEvaluator } from "../../../chat/pipeline/operating-hours.evaluator";
import { PresetResolver } from "../../../chat/pipeline/preset-resolver";
import { DiscussionOrchestrator } from "../../../chat/pipeline/discussion-orchestrator";

export interface SimulatePersonaChatInput {
  persona: "assistant" | "admin";
  message: string;
}

export interface SimulatePersonaChatResult {
  reply_text: string;
  model_name: string;
  model_id: string;
  persona: "assistant" | "admin";
  bot_name: string;
}

/**
 * Menjalankan simulasi chat AI secara nyata untuk pratinjau persona
 * tanpa menyimpan pesan ke histori chat publik atau mengirim via WhatsApp.
 */
export async function simulatePersonaChat(
  tx: Tx,
  ownerId: string,
  userId: string,
  input: SimulatePersonaChatInput
): Promise<SimulatePersonaChatResult> {
  const isOwner = input.persona === "assistant";

  // 1. Ambil data pemilik usaha
  const [owner] = await tx<{
    business_name: string;
    business_type: string;
    timezone: string | null;
  }[]>`
    SELECT business_name, business_type, timezone
    FROM owners
    WHERE id = ${ownerId}::uuid
    LIMIT 1;
  `;

  const businessName = owner?.business_name || "Bisnis Kami";
  const businessType = owner?.business_type || "usaha";
  const ownerTimezone = owner?.timezone || "Asia/Jakarta";

  // 2. Muat konteks persona, bahasa, dan basis pengetahuan terdaftar (termasuk business_hours)
  const chatContext = await ContextLoader.loadChatContext(
    {
      owner_id: ownerId,
      user_id: userId,
      business_name: businessName,
      business_type: businessType,
      owner_timezone: ownerTimezone,
      owner_status: "active",
    },
    isOwner
  );

  let knowledgeBaseContext = chatContext.knowledgeBaseContext || "";
  if (input.persona === "admin") {
    const hoursStatus = await OperatingHoursEvaluator.evaluate(ownerId, false, "admin");
    if (hoursStatus.isClosed && hoursStatus.reason) {
      knowledgeBaseContext =
        `[STATUS OPERASIONAL SAAT SIMULASI]: Saat ini toko sedang TUTUP (${hoursStatus.reason}). Namun jika pemilik/penguji bertanya jadwal jam buka toko, tetap sebutkan jadwal resmi dari JAM OPERASIONAL RESMI TOKO.\n\n` +
        knowledgeBaseContext;
    }
  }

  // 3. Resolusi preset model AI aktif + cek batas kuota Free/Pro
  const preset = await PresetResolver.resolveRuntimePreset(ownerId, input.persona);
  const botName =
    chatContext.botName || (isOwner ? "Asisten Bisnis" : "Admin Toko");

  const allowance = await checkAiAllowanceAction(tx, ownerId, {
    isPaidModel: preset.tier_required === "pro",
    isOwner: true,
  });
  if (!allowance.allowed && allowance.blockReply) {
    return {
      reply_text: allowance.blockReply,
      model_name: preset.display_name,
      model_id: preset.model_id,
      persona: input.persona,
      bot_name: botName,
    };
  }

  // 4. Eksekusi pemanggilan AI nyata melalui DiscussionOrchestrator
  const result = await DiscussionOrchestrator.executeDiscussionLoop({
    userMessage: input.message,
    persona: input.persona,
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
    },
    memory: {
      recentTurns: [],
    },
    effectiveModel: preset.model_id,
    requestId: `sim-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    preset,
  });

  return {
    reply_text: result.reply,
    model_name: preset.display_name,
    model_id: preset.model_id,
    persona: input.persona,
    bot_name: botName,
  };
}
