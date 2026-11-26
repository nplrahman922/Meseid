import { detectAiScheduleHallucinationText } from "./schedule-draft-prose.parser";

const RAW_SCHEDULE_JSON_BLOCK_RE = /```(?:json)?\s*\{[\s\S]*?"schedule"[\s\S]*?\}\s*```/i;
const RAW_SCHEDULE_JSON_OBJECT_RE = /\{[\s\S]*?"schedule"\s*:\s*\[[\s\S]*?\]\s*\}/i;

/**
 * Menentukan apakah fitur Google Calendar & manajemen jadwal diizinkan pada percakapan ini.
 * Sesuai Opsi B: aktif pada DM assistant maupun Grup mode `assistant`; tetap diblokir pada Grup mode `admin`.
 */
export function canProcessScheduleInChat(
  arg: boolean | { isGroup: boolean; persona?: "assistant" | "admin" }
): boolean {
  if (typeof arg === "boolean") {
    return !arg;
  }
  if (!arg.isGroup) return true;
  return arg.persona === "assistant";
}

/**
 * Mencegah AI di dalam grup mengeluarkan draf agenda, klaim sinkronisasi palsu Google Calendar,
 * atau blok JSON jadwal tanpa menyentuh tabel `pending_actions` maupun `schedules`.
 */
export function guardGroupCalendarAiReply(params: {
  aiReply: string;
  ownerSalutation?: string;
}): { blocked: boolean; replyText: string } {
  const { aiReply, ownerSalutation } = params;
  const hasScheduleJson =
    RAW_SCHEDULE_JSON_BLOCK_RE.test(aiReply) || RAW_SCHEDULE_JSON_OBJECT_RE.test(aiReply);
  const { hasFakeSyncClaim, hasDraftPrompt } = detectAiScheduleHallucinationText(aiReply);

  if (!hasScheduleJson && !hasFakeSyncClaim && !hasDraftPrompt) {
    return { blocked: false, replyText: aiReply };
  }

  const cleaned = aiReply
    .replace(RAW_SCHEDULE_JSON_BLOCK_RE, "")
    .replace(RAW_SCHEDULE_JSON_OBJECT_RE, "")
    .trim();

  const salutation = ownerSalutation?.trim() || "Bos";
  if (hasFakeSyncClaim || hasDraftPrompt || !cleaned) {
    return {
      blocked: true,
      replyText: `Maaf ${salutation}, fitur pengelolaan jadwal dan Google Calendar dinonaktifkan di dalam grup. Silakan kirim instruksi penjadwalan langsung melalui chat pribadi (DM) ya.`,
    };
  }

  return {
    blocked: true,
    replyText: cleaned,
  };
}
