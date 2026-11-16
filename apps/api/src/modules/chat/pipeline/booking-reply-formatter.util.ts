import { normalizeOwnerTimezone } from "./schedule-timezone.util";

export type SupportedBookingLang = "id" | "en" | "ja" | "zh";

function detectMessageLang(text: string): SupportedBookingLang {
  if (!text) return "id";
  if (/[\u3040-\u30ff]/.test(text)) return "ja";
  if (/[\u4e00-\u9fff]/.test(text)) return "zh";

  const idSignals =
    /\b(?:saya|aku|anda|kami|kita|mau|ingin|bisa|tolong|mohon|besok|lusa|hari\s+ini|jam|pukul|pagi|siang|sore|malam|kak|kakak|bos|permintaan|sedang|cek|tim|telah|janji|temu|jadwal|terima\s+kasih|layanan|waktu|maaf|sesuk|enjing|tabuh|hoyong|iso|yaudah|silakan)\b/i;
  const enSignals =
    /\b(?:i|we|you|your|can|would|like|want|book|schedule|appointment|meeting|consult|consultation|tomorrow|today|next|monday|tuesday|wednesday|thursday|friday|saturday|sunday|please|hello|sorry|thank|thanks|am|pm)\b/i;

  const hasId = idSignals.test(text);
  const hasEn = enSignals.test(text);
  if (hasEn && !hasId) return "en";
  return "id";
}

function parseAllowedLangs(raw: string): SupportedBookingLang[] {
  const lower = raw.toLowerCase();
  const langs: SupportedBookingLang[] = [];
  if (/\b(?:indonesia|indo|bahasa indonesia|jawa|sunda)\b/.test(lower)) langs.push("id");
  if (/\b(?:english|inggris|en)\b/.test(lower)) langs.push("en");
  if (/\b(?:japanese|jepang|nihongo|ja|日本語)\b/.test(lower)) langs.push("ja");
  if (/\b(?:chinese|mandarin|中文|zh|china|cina)\b/.test(lower)) langs.push("zh");
  return langs;
}

/**
 * Menentukan bahasa balasan sistem booking dengan memprioritaskan pengaturan Bahasa Personalisasi.
 * Jika Personalisasi diset 'auto', bahasa mengikuti bahasa pesan pengirim (ID/EN/JA/ZH).
 */
export function resolveTargetBookingLanguage(params: {
  responseLanguage?: string;
  userMessage?: string;
  aiReply?: string;
}): SupportedBookingLang {
  const raw = (params.responseLanguage || "").trim();
  const detected = detectMessageLang(`${params.userMessage || ""} ${params.aiReply || ""}`);

  if (!raw || raw.toLowerCase() === "auto") {
    return detected;
  }

  const allowed = parseAllowedLangs(raw);
  if (allowed.length === 0) return "id";
  if (allowed.includes(detected)) return detected;
  return allowed[0]!;
}

function formatLocalizedDateRange(
  startIso: string,
  endIso: string,
  timeZone: string,
  lang: SupportedBookingLang
): string {
  const tz = normalizeOwnerTimezone(timeZone);
  const start = new Date(startIso);
  const end = new Date(endIso);
  const localeMap: Record<SupportedBookingLang, string> = {
    id: "id-ID",
    en: "en-US",
    ja: "ja-JP",
    zh: "zh-CN",
  };
  const locale = localeMap[lang];
  const datePart = new Intl.DateTimeFormat(locale, {
    timeZone: tz,
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(start);
  const startTime = new Intl.DateTimeFormat(locale, {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: lang === "en",
  }).format(start);
  const endTime = new Intl.DateTimeFormat(locale, {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: lang === "en",
  }).format(end);

  return `${datePart}, ${startTime}–${endTime} (${tz})`;
}

export function formatBookingPendingReply(params: {
  lang: SupportedBookingLang;
  customerName: string;
  serviceName: string;
  startAt: string;
  endAt: string;
  timeZone: string;
}): string {
  const rangeStr = formatLocalizedDateRange(params.startAt, params.endAt, params.timeZone, params.lang);
  switch (params.lang) {
    case "en":
      return `Hello ${params.customerName}! Your appointment request has been recorded:\n• Service: ${params.serviceName}\n• Time: ${rangeStr}\n\nYour request is currently pending confirmation from our team. We will get back to you shortly. Thank you!`;
    case "ja":
      return `${params.customerName}様、ご予約リクエストを受け付けました：\n• 内容: ${params.serviceName}\n• 日時: ${rangeStr}\n\n現在、担当者による承認待ち（確認中）となっております。確認次第ご連絡いたします。よろしくお願いいたします。`;
    case "zh":
      return `${params.customerName} 您好！您的预约请求已登记：\n• 服务项目: ${params.serviceName}\n• 预约时间: ${rangeStr}\n\n目前正等待团队审核确认，确认后我们会尽快联系您。谢谢！`;
    default:
      return `Halo kak ${params.customerName}! Permintaan janji temu kakak telah kami catat:\n• Layanan: ${params.serviceName}\n• Waktu: ${rangeStr}\n\nPermintaan ini sedang menunggu konfirmasi dari tim kami. Kami akan segera menghubungi kakak kembali. Terima kasih! 🙏`;
  }
}

export function formatBookingConflictReply(params: {
  lang: SupportedBookingLang;
  slots: Array<{ startAt: string; endAt: string; label: string }>;
  timeZone: string;
}): string {
  const slotLabels = params.slots.map((s) =>
    params.lang === "id"
      ? s.label
      : formatLocalizedDateRange(s.startAt, s.endAt, params.timeZone, params.lang)
  );
  const bulletList = slotLabels.map((l) => `• ${l}`).join("\n");

  switch (params.lang) {
    case "en":
      return params.slots.length > 0
        ? `Sorry, the requested time slot is already occupied.\n\nAvailable alternative slots:\n${bulletList}\n\nWould you like to pick one of these times?`
        : `Sorry, the requested time slot is full. Please let us know another day or time that works for you.`;
    case "ja":
      return params.slots.length > 0
        ? `申し訳ございませんが、ご指定のお時間はすでに他の予定が入っております。\n\n空いている代替時間帯はこちらです：\n${bulletList}\n\n上記の中からご希望の日時はございますか？`
        : `申し訳ございませんが、ご希望の日時は満枠となっております。別の日時をご指定いただけますか？`;
    case "zh":
      return params.slots.length > 0
        ? `抱歉，您选择的时间段已有其他安排。\n\n以下为附近可预约的空闲时段：\n${bulletList}\n\n请问您方便选择以上哪个时间呢？`
        : `抱歉，该时段已满，请您提供其他方便的日期和时间。`;
    default:
      return params.slots.length > 0
        ? `Halo kak! Mohon maaf, waktu yang kakak pilih sudah terisi agenda lain.\n\nSebagai alternatif, berikut slot kosong terdekat yang tersedia:\n${bulletList}\n\nApakah kakak berkenan memilih salah satu waktu di atas? 🙏`
        : `Halo kak! Mohon maaf, slot terdekat sedang penuh. Silakan sebutkan hari/jam lain yang kakak inginkan ya kak 🙏`;
  }
}

export function formatBookingGuardReply(
  lang: SupportedBookingLang,
  bookingEnabled: boolean
): string {
  if (!bookingEnabled) {
    switch (lang) {
      case "en":
        return "Sorry, automated appointment booking via chat is currently disabled. Please contact our team directly or ask about our other services.";
      case "ja":
        return "申し訳ございませんが、現在チャットでの自動予約機能は無効になっております。直接スタッフまでお問い合わせいただくか、他のサービスについてご質問ください。";
      case "zh":
        return "抱歉，目前聊天自动预约功能暂未开启。请直接联系我们的客服团队，或咨询其他门店服务信息。";
      default:
        return "Mohon maaf kak, fitur reservasi atau booking jadwal otomatis via chat saat ini sedang tidak aktif. Silakan hubungi tim kami secara langsung atau tanyakan informasi layanan toko lainnya ya kak. 🙏";
    }
  }

  switch (lang) {
    case "en":
      return "Sorry, your booking request has not been automatically recorded yet. Please resend in one complete message with the service, day/date, and exact time (e.g., *Book consultation tomorrow at 10 AM*).";
    case "ja":
      return "申し訳ございませんが、ご予約リクエストがシステムに自動登録されておりません。ご希望の「サービス内容・日付・時間」を1つのメッセージで再度お送りください（例：*明日午前10時に相談を予約したいです*）。";
    case "zh":
      return "抱歉，系统尚未自动登记您的预约请求。请在一条完整消息中说明服务项目、具体日期和时间（例如：*预约明天上午10点的咨询*）。";
    default:
      return "Mohon maaf kak, permintaan booking kakak belum tercatat otomatis di sistem kami. Agar langsung tercatat dan diteruskan ke owner, mohon ketik lengkap dalam 1 pesan berisi layanan serta hari/tanggal & jam yang jelas (contoh: *Mau booking konsultasi besok jam 13.00*) 🙏";
  }
}
