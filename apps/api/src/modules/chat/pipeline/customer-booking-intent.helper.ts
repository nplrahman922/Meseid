import {
  formatBookingGuardReply,
  localizeBookingReplyText,
  resolveTargetBookingLanguage,
} from "./booking-reply-formatter.util";
import type { translateBookingReplyAction } from "./booking-reply-translator.action";

const FAKE_BOOKING_PROCESSED_RE =
  /(?:(?:permintaan\s+(?:janji\s+temu|booking|reservasi)|slot\s+(?:waktu|jam)|jadwal\s+temu).{0,80}(?:sedang\s+(?:kami\s+)?(?:proses|periksa|cek)|telah\s+(?:kami\s+)?catat|menunggu\s+konfirmasi|belum\s+ada\s+konfirmasi)|(?:sedang\s+(?:kami\s+)?(?:proses|periksa|cek)|belum\s+ada\s+konfirmasi(?:\s+resmi)?|telah\s+(?:kami\s+)?catat).{0,80}(?:permintaan\s+(?:janji\s+temu|booking|reservasi)|booking\s+(?:Anda|kakak)|slot\s+(?:jam|waktu))|(?:your\s+)?(?:appointment|booking|reservation|consultation|slot).{0,60}(?:has\s+been\s+(?:booked|scheduled|confirmed|recorded|noted)|is\s+(?:now\s+)?(?:confirmed|booked|scheduled|pending\s+confirmation))|(?:予約(?:を|が)(?:承りました|確定|完了)|ご予約.{0,30}(?:受け付け|確定)|已为您?预约|预约成功|已安排.{0,20}预约))/i;

/**
 * Mencegah AI Admin mengklaim booking sudah dicatat/diproses padahal belum tersimpan di tabel bookings.
 */
export function guardFakeCustomerBookingReply(
  aiReply: string,
  bookingEnabled: boolean,
  options?: { responseLanguage?: string; userMessage?: string }
): { blocked: boolean; replyText: string } {
  if (!FAKE_BOOKING_PROCESSED_RE.test(aiReply)) {
    return { blocked: false, replyText: aiReply };
  }

  const lang = resolveTargetBookingLanguage({
    responseLanguage: options?.responseLanguage,
    userMessage: options?.userMessage,
    aiReply,
  });

  return {
    blocked: true,
    replyText: formatBookingGuardReply(lang, bookingEnabled),
  };
}

/**
 * Versi terlokalisasi penuh: memakai fast-path Markdown untuk 12 bahasa bawaan dan LLM Translator untuk bahasa lainnya.
 */
export async function guardFakeCustomerBookingReplyLocalized(
  aiReply: string,
  bookingEnabled: boolean,
  options?: {
    responseLanguage?: string;
    userMessage?: string;
    modelId?: string;
    translatorFn?: typeof translateBookingReplyAction;
  }
): Promise<{ blocked: boolean; replyText: string }> {
  const syncRes = guardFakeCustomerBookingReply(aiReply, bookingEnabled, options);
  if (!syncRes.blocked) {
    return syncRes;
  }

  const lang = resolveTargetBookingLanguage({
    responseLanguage: options?.responseLanguage,
    userMessage: options?.userMessage,
    aiReply,
  });
  const replyText = await localizeBookingReplyText({
    baseReply: syncRes.replyText,
    fastLang: lang,
    responseLanguage: options?.responseLanguage,
    userMessage: options?.userMessage,
    aiReply,
    modelId: options?.modelId,
    translatorFn: options?.translatorFn,
  });

  return { blocked: true, replyText };
}
