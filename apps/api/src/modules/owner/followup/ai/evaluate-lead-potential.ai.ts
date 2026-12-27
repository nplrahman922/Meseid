import { aiAdapter } from "../../../../adapters/ai";
import { PresetResolver } from "../../../chat/pipeline/preset-resolver";
import type { FollowupInterval } from "../followup.types";

export interface LeadEvaluationInput {
  ownerId: string;
  businessName: string;
  businessType: string;
  customBusinessType?: string | null;
  businessDescription?: string | null;
  kbSummaryText?: string | null;
  customLeadCriteria?: string | null;
  adminBotName: string;
  adminPersonaPrompt: string | null;
  customerName: string | null;
  inactivityHours: number;
  messages: Array<{ role: "user" | "assistant"; content: string; createdAt: string }>;
}

export interface LeadEvaluationResult {
  isPotential: boolean;
  potentialScore: number;
  potentialLevel: "high" | "medium" | "low";
  summary: string;
  reason: string;
  suggestedInterval: FollowupInterval;
  draftMessage: string;
}

function extractFirstJsonObject(raw: string): Record<string, any> | null {
  const cleaned = raw.replace(/```json\s*/gi, "").replace(/```\s*/g, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}

export async function evaluateLeadPotentialAi(
  input: LeadEvaluationInput
): Promise<LeadEvaluationResult | null> {
  const preset = await PresetResolver.resolveRuntimePreset(input.ownerId, "admin");
  const transcript = input.messages
    .slice(-12)
    .map((m) => `${m.role === "user" ? "Pelanggan" : input.adminBotName}: ${m.content.slice(0, 350)}`)
    .join("\n");

  const effectiveBizType = input.customBusinessType?.trim()
    ? `${input.businessType} (${input.customBusinessType.trim()})`
    : input.businessType;

  const systemPrompt = [
    `Anda adalah Analis Prospek Penjualan untuk bisnis "${input.businessName}" (bidang: ${effectiveBizType}).`,
    input.businessDescription?.trim()
      ? `Deskripsi usaha: ${input.businessDescription.trim().slice(0, 350)}`
      : null,
    `Tugas Anda: nilai apakah pelanggan ini POTENSIAL untuk di-follow-up karena berhenti di tengah percakapan sebelum transaksi/kesepakatan selesai.`,
    input.customLeadCriteria?.trim()
      ? `ATURAN PRIORITAS OWNER (WAJIB DIPATUHI): ${input.customLeadCriteria.trim().slice(0, 600)}`
      : null,
    input.kbSummaryText?.trim()
      ? `Katalog / Knowledge Base resmi bisnis ini (cocokkan topik chat dengan item di sini; JANGAN mengarang harga/promo di luar daftar ini):\n${input.kbSummaryText.trim()}`
      : null,
    `JANGAN anggap potensial jika: percakapan sudah tuntas/deal/sudah bayar, pelanggan sudah jelas menolak, hanya salam/spam/salah sambung, keluhan selesai, atau tidak memenuhi Aturan Prioritas Owner.`,
    input.adminPersonaPrompt
      ? `Gaya bicara CS bisnis untuk draf pesan follow-up: ${input.adminPersonaPrompt.slice(0, 400)}`
      : `Gaya bicara draf: ramah, sopan, hangat, ringkas, natural (bukan bahasa broadcast kaku).`,
    `Balas HANYA JSON valid dengan struktur persis:`,
    `{"isPotential":boolean,"potentialScore":0-100,"summary":"ringkasan 1-2 kalimat konteks prospek untuk owner","reason":"alasan spesifik merujuk produk/layanan di KB atau aturan owner","suggestedInterval":"3_days"|"1_week"|"1_month"|"now","draftMessage":"pesan follow-up singkat 2-3 kalimat natural sesuai produk di KB tanpa mengarang harga/promo"}`,
  ]
    .filter(Boolean)
    .join("\n");

  const userPrompt = [
    `Nama pelanggan: ${input.customerName || "Pelanggan"}`,
    `Lama tidak membalas: sekitar ${Math.round(input.inactivityHours)} jam`,
    `Riwayat percakapan terakhir:\n${transcript}`,
  ].join("\n\n");

  const res = await aiAdapter.chat({
    model: preset.model_id,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    temperature: 0.25,
    maxTokens: 500,
    timeoutMs: 25_000,
    providerConfig: preset.provider_config,
    extraParams: preset.extra_params,
  });

  const parsed = extractFirstJsonObject(res.content || "");
  if (!parsed) return null;

  const score = Math.min(100, Math.max(0, Math.round(Number(parsed.potentialScore ?? 0))));
  const potentialLevel: "high" | "medium" | "low" =
    score >= 80 ? "high" : score >= 60 ? "medium" : "low";
  const rawInt = String(parsed.suggestedInterval || "3_days");
  const suggestedInterval: FollowupInterval =
    rawInt === "1_week" || rawInt === "1_month" || rawInt === "now" ? rawInt : "3_days";

  return {
    isPotential: Boolean(parsed.isPotential),
    potentialScore: score,
    potentialLevel,
    summary: String(parsed.summary || "").trim().slice(0, 400),
    reason: String(parsed.reason || "").trim().slice(0, 260),
    suggestedInterval,
    draftMessage: String(parsed.draftMessage || "").trim().slice(0, 800),
  };
}
