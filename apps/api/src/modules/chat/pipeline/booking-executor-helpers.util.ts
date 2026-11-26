import type { InboundMessageInput } from "../chat.schema";
import { ScheduleTimeParser } from "./schedule-time.parser";
import type { ScheduleDraftScope } from "./schedule-draft-scope.helper";

const AFFIRMATIVE_RE =
  /^(?:ya|iya|yup|yes|ok|oke|okay|setuju|lanjut|kirim|ajukan|confirm|konfirmasi|betul|benar|sip|siap|gas|boleh|はい|好|네|sí|oui|ja|sim|да)[!.,\s]*$/i;
const SHORT_AFFIRMATIVE_START_RE =
  /^(?:ya|iya|yes|ok|oke|setuju|konfirmasi|confirm)\b/i;
const CANCELLATION_RE =
  /^(?:batal|batalkan|cancel|tidak|enggak|engga|gak|nggak|ndak|jangan|no|nope|abort|いいえ|不|아니요|non|nein)[!.,\s]*$/i;
const RESCHEDULE_HINT_RE =
  /\b(?:ubah|ganti|pindah|geser|reschedule|bukan\s+jam|jangan\s+jam|jadinya|tapi)\b/i;

export const BOOKING_INTENT_RE =
  /\b(?:booking|book|reservasi|janji\s*temu|appointment|jadwal(?:kan)?|ketemu\s+owner|temu(?:i|kan)?\s+owner|konsultasi|slot)\b/i;

/**
 * Mengecek apakah pesan pelanggan berupa persetujuan polos tanpa mengubah waktu/jam.
 */
export function isPlainAffirmativeDecision(text: string, timeZone: string): boolean {
  const clean = text.trim();
  if (!clean) return false;
  if (AFFIRMATIVE_RE.test(clean)) return true;
  if (clean.length > 60 || !SHORT_AFFIRMATIVE_START_RE.test(clean)) return false;
  if (RESCHEDULE_HINT_RE.test(clean)) return false;
  return !ScheduleTimeParser.parseDateTimeRange(clean, new Date(), timeZone);
}

/**
 * Mengecek apakah pesan pelanggan berniat membatalkan draf pengajuan booking.
 */
export function isCancellationReply(text: string): boolean {
  return CANCELLATION_RE.test(text.trim());
}

/**
 * Membersihkan judul layanan dari typo LLM (mis. "Janemu temu") atau embel-embel waktu.
 */
export function sanitizeBookingServiceName(rawTitle?: string | null): string {
  if (!rawTitle) return "";
  const clean = rawTitle
    .trim()
    .replace(/\bjanemu\s+temu\b/gi, "Janji Temu")
    .replace(
      /\s*[-–]\s*(?:besok|lusa|hari\s+ini|senin|selasa|rabu|kamis|jumat|sabtu|minggu|jam\s+\d{1,2}[:.]\d{2}).*$/i,
      ""
    )
    .trim();
  if (!clean || clean.toLowerCase() === "agenda usaha") return "";
  return clean;
}

export function collectRecentCustomerContext(
  userMessage: string,
  recentTurns?: Array<{ role: string; content: string }>
): string {
  if (!recentTurns || recentTurns.length === 0) return userMessage;
  const recentUsers = recentTurns
    .filter((t) => t.role === "user" && t.content?.trim())
    .slice(-2)
    .map((t) => t.content.trim());
  if (recentUsers.length === 0) return userMessage;
  return `${recentUsers.join(" | ")} | ${userMessage}`;
}

export function buildCustomerDraftScope(
  payload: InboundMessageInput,
  customerName: string,
  isGroup?: boolean
): ScheduleDraftScope {
  return {
    channel: payload.channel,
    chatId: payload.chat_id,
    senderId: payload.sender_id,
    senderName: customerName,
    isGroup: Boolean(isGroup),
    isVerifiedOwnerSender: false,
  };
}
