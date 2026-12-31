import { aiAdapter } from "../../../../adapters/ai";
import { PresetResolver } from "../../../chat/pipeline/preset-resolver";

export interface EnhanceGroupWelcomeAiInput {
  ownerId: string;
  personaMode: "assistant" | "admin";
  businessName: string;
  groupName: string;
  personaPrompt?: string | null;
  renderedMessage: string;
  requiredMentionTokens: string[];
}

/**
 * Memparafrase tipis pesan sapaan grup agar terasa lebih hangat dan tidak kaku (Khusus Paket Pro).
 * Fail-safe: jika AI gagal, timeout, atau menghilangkan token @mention wajib, otomatis kembali ke template asli.
 */
export async function enhanceGroupWelcomeWithAi(
  input: EnhanceGroupWelcomeAiInput
): Promise<{ message: string; aiEnhanced: boolean }> {
  try {
    const preset = await PresetResolver.resolveRuntimePreset(
      input.ownerId,
      input.personaMode
    );

    const mentionNote =
      input.requiredMentionTokens.length > 0
        ? `WAJIB pertahankan token mention berikut PERSIS TANPA DIUBAH satu huruf/angka pun: ${input.requiredMentionTokens.join(", ")}.`
        : "Tidak perlu menambahkan @mention baru.";

    const systemPrompt = [
      `Anda adalah asisten sapaan grup untuk bisnis "${input.businessName}" di grup "${input.groupName}".`,
      `Tugas: tulis ulang pesan sapaan member baru berikut dengan variasi kata yang lebih hangat, natural, dan ramah (maksimal 3-4 kalimat singkat).`,
      `ATURAN KETAT:`,
      `1. JANGAN mengubah makna, informasi, harga, tautan, atau instruksi dari pesan acuan.`,
      `2. JANGAN mengarang promo, diskon, atau informasi tambahan yang tidak ada di pesan acuan.`,
      `3. ${mentionNote}`,
      `4. Balas HANYA dengan teks pesan sapaan final (tanpa pembuka, tanpa tanda kutip pembungkus, tanpa catatan tambahan).`,
      input.personaPrompt
        ? `Gaya bahasa bisnis: ${input.personaPrompt.slice(0, 350)}`
        : null,
    ]
      .filter(Boolean)
      .join("\n");

    const res = await aiAdapter.chat({
      model: preset.model_id,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Pesan acuan:\n${input.renderedMessage}` },
      ],
      temperature: 0.55,
      maxTokens: 350,
      timeoutMs: 12_000,
      providerConfig: preset.provider_config,
      extraParams: preset.extra_params,
    });

    const candidate = (res.content || "").trim().replace(/^["']|["']$/g, "").trim();
    if (!candidate || candidate.length < 8 || candidate.length > 1800) {
      return { message: input.renderedMessage, aiEnhanced: false };
    }

    // Pastikan tidak ada token @mention wajib yang hilang akibat parafrase AI
    const missingMention = input.requiredMentionTokens.some(
      (token) => token.startsWith("@") && !candidate.includes(token)
    );
    if (missingMention) {
      return { message: input.renderedMessage, aiEnhanced: false };
    }

    return { message: candidate, aiEnhanced: true };
  } catch {
    return { message: input.renderedMessage, aiEnhanced: false };
  }
}
