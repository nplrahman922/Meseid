/**
 * Kamus Kata Terlarang Default (Seed & Offline Fallback) untuk Sensor Otomatis Meseid.
 * Di lingkungan produksi, sumber utama dibaca dinamis dari tabel `moderation_lexicons` PostgreSQL.
 */

export const SARA_LEXICON: string[] = [
  "kafir",
  "penista agama",
  "sesat",
  "pribumi kafir",
  "antek aseng",
  "antek yahudi",
  "cina bangsat",
  "jawa kuli",
  "batak kasar",
  "papua monyet",
  "teroris agama",
  "syiah sesat",
  "wahabi sesat",
  "babi kristen",
  "onta islam",
];

export const PROFANITY_LEXICON: string[] = [
  "anjing",
  "anjir",
  "anjrit",
  "babi",
  "bangsat",
  "bajingan",
  "kontol",
  "memek",
  "pantek",
  "perek",
  "jembut",
  "itil",
  "ngentot",
  "pepek",
  "tai",
  "kampret",
  "bego",
  "goblok",
  "tolol",
  "idiot",
  "cacat mental",
  "pukimak",
  "lonte",
  "pelacur",
  "sundal",
  "cukimai",
  "asu",
  "matamu",
  "jancok",
  "jancuk",
  "dancok",
  "tempik",
  // Slang & singkatan kasar Indonesia
  "ajg",
  "anj",
  "bgst",
  "bgsd",
  "kntl",
  "mmk",
  "ngtd",
  "peler",
  "cok",
  "cuk",
  "coeg",
  "brengsek",
  "keparat",
  "sialan",
  "pecun",
  "jablay",
  "taik",
  "goblog",
  "biji",
];

export const SPAM_PROMO_LEXICON: string[] = [
  "slot gacor",
  "slot online",
  "judol",
  "judi online",
  "maxwin",
  "pragmatic play",
  "situs gacor",
  "daftar slot",
  "link slot",
  "scatter hitam",
  "zeus gacor",
  "olympus gacor",
  "depo pulsa",
  "depo 10k",
  "depo 25k",
  "wd kilat",
  "pinjol tanpa ktp",
  "pinjol cair",
  "dana kaget tipu",
  "bokep",
  "open bo",
  "vcs barbar",
  "link bokep",
  "video porno",
];

/**
 * Kata-kata bermakna ganda/homonim yang memerlukan pemeriksaan konteks AI terlebih dahulu
 * sebelum diputuskan sebagai pelanggaran.
 */
export const DEFAULT_AI_CHECK_TERMS: string[] = [
  "anjing",
  "babi",
  "asu",
  "tai",
  "sesat",
  "kafir",
  "biji",
];

export interface ModerationLexiconBundle {
  sara: string[];
  profanity: string[];
  spam: string[];
  aiCheckTerms?: string[];
}

export function getDefaultLexicons(): ModerationLexiconBundle {
  return {
    sara: SARA_LEXICON,
    profanity: PROFANITY_LEXICON,
    spam: SPAM_PROMO_LEXICON,
    aiCheckTerms: DEFAULT_AI_CHECK_TERMS,
  };
}
