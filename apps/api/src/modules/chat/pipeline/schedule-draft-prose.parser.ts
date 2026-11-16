import { ScheduleTimeParser } from "./schedule-time.parser";

export interface ExtractedProseScheduleDraft {
  title: string;
  startAt: string;
  endAt: string;
}

const FAKE_SYNC_CLAIM_RE =
  /(?:telah|sudah|berhasil)\s+(?:dicatat|disinkronkan|dimasukkan|tersimpan|sinkron)(?:\s+(?:dan\s+\w+\s+)?di|\s+ke)?\s+(?:google\s+calendar|kalender(?:\s+kamu|\s+anda)?)|proses\s+validasi\s+google\s+calendar\s+berhasil/i;

const DRAFT_CONFIRM_PROMPT_RE =
  /(?:draf\s+(?:agenda|jadwal|konfirmasi)|apakah\s+ingin\s+saya\s+sinkronkan\s+ke\s+google\s+calendar|silakan\s+(?:jawab|ketik)\s+\*?ya\*?\s+untuk\s+(?:lanjutkan|konfirmasi)|validasi\s+koneksi\s+google\s+calendar)/i;

/**
 * Mendeteksi apakah balasan AI berupa klaim sinkronisasi palsu atau draf konfirmasi prosa
 * yang tidak melalui jalur ScheduleOrchestrator.
 */
export function detectAiScheduleHallucinationText(aiReply: string): {
  hasFakeSyncClaim: boolean;
  hasDraftPrompt: boolean;
} {
  return {
    hasFakeSyncClaim: FAKE_SYNC_CLAIM_RE.test(aiReply),
    hasDraftPrompt: DRAFT_CONFIRM_PROMPT_RE.test(aiReply),
  };
}

/**
 * Mengekstrak kandidat jadwal dari draf prosa terstruktur AI (mis. format poin 1. Judul, 2. Tanggal & Waktu)
 * agar Interceptor dapat menyimpannya menjadi pending_actions yang valid.
 */
export function extractScheduleFromAiProse(
  aiReply: string,
  userMessage: string,
  timeZone = "Asia/Jakarta",
  referenceDate: Date = new Date()
): ExtractedProseScheduleDraft | null {
  const titleMatch = aiReply.match(
    /^[ \t]*(?:\d+\.|[-*•])?[ \t]*\*?(?:Judul(?:\s+kegiatan|\s+acara)?|Acara|Agenda)\*?[ \t]*[:=][ \t]*([^\n]+)/im
  );
  const timeLineMatch = aiReply.match(
    /^[ \t]*(?:\d+\.|[-*•])?[ \t]*\*?(?:Tanggal\s*(?:&|dan)?\s*Waktu|Waktu|Jadwal)\*?[ \t]*[:=][ \t]*([^\n]+)/im
  );

  const candidateTitle = titleMatch?.[1]
    ?.replace(/[*_`]/g, "")
    .trim();

  if (timeLineMatch?.[1]) {
    const cleanTimeLine = timeLineMatch[1]
      .replace(/[*_`]/g, "")
      // Ubah "17.00–18.00" -> ambil jam mulai agar tidak mengganggu parser jam
      .replace(/(\d{1,2})[.:](\d{2})\s*[–\-—]\s*\d{1,2}[.:]\d{2}/g, "$1:$2")
      .trim();
    const parsedFromProse = ScheduleTimeParser.parseDateTimeRange(
      cleanTimeLine,
      referenceDate,
      timeZone
    );
    if (parsedFromProse) {
      return {
        title: candidateTitle || parsedFromProse.extractedTitle || "Agenda Usaha",
        startAt: parsedFromProse.startAt,
        endAt: parsedFromProse.endAt,
      };
    }
  }

  const parsedFromUser = ScheduleTimeParser.parseDateTimeRange(
    userMessage,
    referenceDate,
    timeZone
  );
  if (parsedFromUser) {
    return {
      title: candidateTitle || parsedFromUser.extractedTitle || "Agenda Usaha",
      startAt: parsedFromUser.startAt,
      endAt: parsedFromUser.endAt,
    };
  }

  return null;
}
