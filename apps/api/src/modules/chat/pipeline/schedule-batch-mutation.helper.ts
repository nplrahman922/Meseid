import type { AiScheduleItem } from "../../../adapters/ai/types";

export interface ActiveScheduleCandidate {
  id: string;
  title: string;
  start_at: Date;
  end_at: Date;
}

const MAX_BATCH_MUTATIONS = 15;

const STOP_WORDS = new Set([
  "jadwal", "agenda", "acara", "hapus", "batalkan", "batal", "cancel", "delete",
  "ubah", "ganti", "edit", "pengingat", "reminder", "ingatkan", "tolong", "oke",
  "sekarang", "yang", "dan", "serta", "sama", "juga", "semua", "seluruh", "ya",
  "dong", "kak", "bos", "apakah", "bisa", "jadi", "menit", "sebelumnya", "jam",
  "besok", "lusa", "hari", "ini", "untuk", "dari", "pada", "di", "ke", "the", "and",
]);

const DELETE_ALL_RE =
  /\b(?:semua|seluruh|all|semuanya|keduanya|dua[\s-]*duanya)\s*(?:jadwal|agenda|acara)?\b/i;

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/gi, " ")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

function splitCompositeTitleQuery(raw?: string | null): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(/\s+(?:dan|serta|and)\s+|\s*[,;&/]\s*/i)
    .map((part) => part.replace(/^(?:jadwal|agenda|acara)\s+/i, "").trim())
    .filter((part) => part.length >= 2);
}

function findBestMatchForQuery<T extends ActiveScheduleCandidate>(
  schedules: T[],
  query: string,
  excludeIds: Set<string>
): T | null {
  const clean = query.trim().toLowerCase();
  if (!clean) return null;

  const pool = schedules.filter((s) => !excludeIds.has(s.id));
  if (pool.length === 0) return null;

  const exact = pool.find((s) => s.title.toLowerCase() === clean);
  if (exact) return exact;

  const partial = pool.find(
    (s) => s.title.toLowerCase().includes(clean) || clean.includes(s.title.toLowerCase())
  );
  if (partial) return partial;

  const queryTokens = tokenize(clean);
  if (queryTokens.length === 0) return null;

  let best: { item: T; score: number } | null = null;
  for (const item of pool) {
    const titleTokens = tokenize(item.title);
    if (titleTokens.length === 0) continue;
    const overlap = queryTokens.filter((qt) =>
      titleTokens.some((tt) => tt === qt || tt.includes(qt) || qt.includes(tt))
    ).length;
    if (overlap > 0 && (!best || overlap > best.score)) {
      best = { item, score: overlap };
    }
  }
  return best?.item || null;
}

/**
 * Menentukan aksi mutasi jadwal aktif (delete atau edit_reminder) baik dari `aiSchedule`
 * maupun dari array `aiSchedules` (mode majemuk / batch).
 */
export function resolveMutationAction(
  aiSchedule?: AiScheduleItem | null,
  aiSchedules?: AiScheduleItem[] | null
): "delete" | "edit_reminder" | null {
  if (aiSchedule?.action === "delete" || aiSchedule?.action === "edit_reminder") {
    return aiSchedule.action;
  }
  if (Array.isArray(aiSchedules) && aiSchedules.length > 0) {
    const first = aiSchedules.find(
      (s) => s?.action === "delete" || s?.action === "edit_reminder"
    );
    if (first?.action === "delete" || first?.action === "edit_reminder") {
      return first.action;
    }
  }
  return null;
}

/**
 * Menyelesaikan satu atau beberapa target agenda aktif yang dimaksud Owner untuk
 * aksi `delete` atau `edit_reminder` (mendukung multi-item dari `aiSchedules`,
 * judul gabungan "A dan B", pesan pengguna, serta perintah "semua jadwal").
 */
export function resolveScheduleMutationTargets<T extends ActiveScheduleCandidate>(params: {
  schedules: T[];
  action: "delete" | "edit_reminder";
  aiSchedule?: AiScheduleItem | null;
  aiSchedules?: AiScheduleItem[] | null;
  userMessage?: string;
}): T[] {
  const { schedules, action, aiSchedule, aiSchedules, userMessage = "" } = params;
  if (schedules.length === 0) return [];

  if (DELETE_ALL_RE.test(userMessage)) {
    return schedules.slice(0, MAX_BATCH_MUTATIONS);
  }

  const rawQueries: string[] = [];

  if (Array.isArray(aiSchedules)) {
    for (const item of aiSchedules) {
      if (item?.action !== action) continue;
      const q = item.target_title || item.title;
      rawQueries.push(...splitCompositeTitleQuery(q));
    }
  }

  if (aiSchedule?.action === action) {
    const q = aiSchedule.target_title || aiSchedule.title;
    rawQueries.push(...splitCompositeTitleQuery(q));
  }

  // Ekstrak juga segmen kata kunci dari pesan user jika menyebut beberapa agenda ("A dan B")
  if (/\b(?:dan|serta|sama|&|,)\b/i.test(userMessage)) {
    const userSegments = splitCompositeTitleQuery(userMessage);
    for (const seg of userSegments) {
      rawQueries.push(seg);
    }
  }

  const uniqueQueries = Array.from(new Set(rawQueries.map((q) => q.trim()).filter(Boolean)));
  const matched: T[] = [];
  const matchedIds = new Set<string>();

  for (const query of uniqueQueries) {
    const hit = findBestMatchForQuery(schedules, query, matchedIds);
    if (hit) {
      matched.push(hit);
      matchedIds.add(hit.id);
      if (matched.length >= MAX_BATCH_MUTATIONS) break;
    }
  }

  // Fallback jika user menyebut beberapa agenda tapi belum ada kecocokan untuk semua token
  if (matched.length === 0 && schedules.length > 0) {
    matched.push(schedules[0]!);
  }

  return matched;
}
