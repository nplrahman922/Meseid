import { chatWithFallback } from "../../../adapters/ai/client/chat-fallback";
import { modelProfilesRegistry } from "../../../adapters/ai/eval/model-profiles.registry";
import { PromptEngine } from "../../../adapters/ai/prompts/prompt-engine";
import { createModuleLogger } from "../../../logs";
import { validateTranslatedBookingReply } from "./booking-reply-validator.util";

const translatorLogger = createModuleLogger("booking-reply-translator");

export interface TranslateBookingReplyParams {
  baseReply: string;
  targetDirective: string;
  userMessage?: string;
  modelId?: string;
  requiredNumericTokens?: string[];
  timeoutMs?: number;
  completionFn?: typeof chatWithFallback;
}

/**
 * Menerjemahkan template balasan booking faktual menggunakan LLM aktif server,
 * lalu memverifikasi integritas angka jadwal & anti-CoT sebelum dikirim (fallback aman ke baseReply).
 */
export async function translateBookingReplyAction(
  params: TranslateBookingReplyParams
): Promise<string> {
  const modelId = params.modelId?.trim() || "nvidia/nemotron-3.5-lightning-free";
  const profile = modelProfilesRegistry.getProfile(modelId);
  const expectJson = Boolean(profile.supportsJsonMode);
  const effectiveMaxTokens = Math.max(profile.maxTokens || 800, 4096);

  const targetRule =
    params.targetDirective === "auto"
      ? "SAMA PERSIS dengan bahasa/skrip yang digunakan pada PESAN PENGGUNA."
      : `SESUAI PENGATURAN BAHASA OWNER: "${params.targetDirective}".`;

  const outputFormatRule = expectJson
    ? 'WAJIB keluarkan HANYA JSON valid berbentuk {"reply": "<teks balasan final siap kirim ke WhatsApp>"} tanpa teks lain di luar JSON.'
    : 'Keluarkan HANYA teks balasan final siap kirim ke WhatsApp (atau JSON {"reply": "..."}), TANPA pembuka, penjelasan, sitasi [1], atau proses berpikir internal.';

  const systemPrompt = PromptEngine.loadTemplate("booking-reply-translator.system.md", {
    targetRule,
    outputFormatRule,
  });

  const userPrompt = [
    `PESAN PENGGUNA (referensi bahasa/konteks):\n"${(params.userMessage || "").trim()}"`,
    "",
    `TEMPLATE BALASAN FAKTUAL YANG HARUS DITERJEMAHKAN:\n${params.baseReply}`,
  ].join("\n");

  const runCompletion = params.completionFn || chatWithFallback;
  try {
    const res = await runCompletion({
      model: modelId,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.2,
      max_tokens: effectiveMaxTokens,
      response_format: expectJson ? { type: "json_object" } : undefined,
      timeout_ms: params.timeoutMs ?? 12_000,
      tierPolicy: modelId.includes("free") || modelId.includes("nemotron") ? "free_only" : "paid_allowed",
    });

    const checked = validateTranslatedBookingReply({
      rawOutput: res.content || "",
      expectJson,
      requiredNumericTokens: params.requiredNumericTokens || [],
    });

    if (!checked.ok) {
      translatorLogger.warn("Validasi terjemahan booking gagal, fallback ke fast-path Markdown", {
        modelId,
        reason: checked.reason,
      });
      return params.baseReply;
    }

    return checked.reply;
  } catch (err: any) {
    translatorLogger.warn(`Penerjemahan booking LLM gagal (${modelId}), fallback ke fast-path: ${err.message}`);
    return params.baseReply;
  }
}
