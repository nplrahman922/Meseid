export type SupportedBookingLang =
  | "id"
  | "en"
  | "zh"
  | "es"
  | "ar"
  | "hi"
  | "pt"
  | "ru"
  | "ja"
  | "fr"
  | "de"
  | "ko";

export interface BookingLanguageEntry {
  code: SupportedBookingLang;
  locale: string;
  hour12: boolean;
  settingPattern: RegExp;
  scriptPattern?: RegExp;
  keywordPattern?: RegExp;
}

export const BOOKING_LANGUAGE_REGISTRY: readonly BookingLanguageEntry[] = [
  {
    code: "ja",
    locale: "ja-JP",
    hour12: false,
    settingPattern: /\b(?:japanese|jepang|nihongo|ja)\b|日本語/i,
    scriptPattern: /[\u3040-\u30ff]/,
  },
  {
    code: "ko",
    locale: "ko-KR",
    hour12: false,
    settingPattern: /\b(?:korean|korea|hangul|ko)\b|한국어/i,
    scriptPattern: /[\uac00-\ud7af\u1100-\u11ff]/,
  },
  {
    code: "zh",
    locale: "zh-CN",
    hour12: false,
    settingPattern: /\b(?:chinese|mandarin|zh|china|cina|tionghoa)\b|中文/i,
    scriptPattern: /[\u4e00-\u9fff]/,
  },
  {
    code: "ar",
    locale: "ar-u-ca-gregory-nu-latn",
    hour12: false,
    settingPattern: /\b(?:arabic|arab|ar)\b|العربية|عربي/i,
    scriptPattern: /[\u0600-\u06ff]/,
  },
  {
    code: "hi",
    locale: "hi-IN",
    hour12: false,
    settingPattern: /\b(?:hindi|india|hi)\b|हिन्दी|हिंदी/i,
    scriptPattern: /[\u0900-\u097f]/,
  },
  {
    code: "ru",
    locale: "ru-RU",
    hour12: false,
    settingPattern: /\b(?:russian|rusia|ru)\b|русский/i,
    scriptPattern: /[\u0400-\u04ff]/,
  },
  {
    code: "id",
    locale: "id-ID",
    hour12: false,
    settingPattern: /\b(?:indonesia|indo|bahasa\s+indonesia|id)\b/i,
    keywordPattern:
      /\b(?:saya|aku|anda|kami|kita|mau|ingin|bisa|tolong|mohon|besok|lusa|hari\s+ini|jam|pukul|pagi|siang|sore|malam|kak|kakak|bos|permintaan|sedang|cek|tim|telah|janji|temu|jadwal|terima\s+kasih|layanan|waktu|maaf|silakan|yaudah|ya|iya|oke|batal|batalkan|setuju|konfirmasi|tidak|enggak|gak|nggak|baik|sip|siap)\b/i,
  },
  {
    code: "en",
    locale: "en-US",
    hour12: true,
    settingPattern: /\b(?:english|inggris|en)\b/i,
    keywordPattern:
      /\b(?:i|we|you|your|can|would|like|want|book|schedule|appointment|meeting|consult|consultation|tomorrow|today|next|monday|tuesday|wednesday|thursday|friday|saturday|sunday|please|hello|sorry|thank|thanks|am|pm|yes|cancel|abort|confirm|okay|no)\b/i,
  },
  {
    code: "es",
    locale: "es-ES",
    hour12: false,
    settingPattern: /\b(?:spanish|spanyol|español|espanol|es)\b/i,
    keywordPattern:
      /\b(?:hola|quiero|reservar|reserva|cita|mañana|manana|hoy|horario|disponible|confirmaci[oó]n|gracias|martes|mi[eé]rcoles|jueves|viernes|por\s+favor|disculpa|lo\s+siento)\b/i,
  },
  {
    code: "fr",
    locale: "fr-FR",
    hour12: false,
    settingPattern: /\b(?:french|perancis|prancis|français|francais|fr)\b/i,
    keywordPattern:
      /\b(?:bonjour|bonsoir|je\s+veux|voudrais|réserver|reserver|rendez-vous|demain|aujourd'hui|horaire|disponible|merci|s'il\s+vous\s+pla[iî]t|mardi|mercredi|jeudi|vendredi|désolé|desole)\b/i,
  },
  {
    code: "de",
    locale: "de-DE",
    hour12: false,
    settingPattern: /\b(?:german|jerman|deutsch|de)\b/i,
    keywordPattern:
      /\b(?:hallo|guten\s+tag|möchte|moechte|buchen|termin|morgen|heute|uhr|beratung|verfügbar|danke|bitte|dienstag|mittwoch|donnerstag|freitag|entschuldigung)\b/i,
  },
  {
    code: "pt",
    locale: "pt-BR",
    hour12: false,
    settingPattern: /\b(?:portuguese|portugis|português|portugues|pt)\b/i,
    keywordPattern:
      /\b(?:olá|ola|quero|agendar|agendamento|marcar|consulta|amanhã|amanha|hoje|horário|horario|disponível|obrigado|obrigada|terça|quarta|quinta|sexta|desculpe)\b/i,
  },
];

export const BOOKING_LANGUAGE_MAP = new Map<SupportedBookingLang, BookingLanguageEntry>(
  BOOKING_LANGUAGE_REGISTRY.map((entry) => [entry.code, entry])
);
