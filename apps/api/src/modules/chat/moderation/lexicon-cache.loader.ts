import { withSystemContext, type Tx } from "../../../db/client";
import { createModuleLogger } from "../../../logs";
import { getDefaultLexicons, type ModerationLexiconBundle } from "./lexicons";
import type { ModerationCategory } from "./moderation.types";

const logger = createModuleLogger("moderation-lexicon-cache");
const CACHE_TTL_MS = 60_000;

interface CacheEntry {
  bundle: ModerationLexiconBundle;
  expiresAt: number;
}

let cachedEntry: CacheEntry | null = null;
let inflightLoad: Promise<ModerationLexiconBundle> | null = null;

/**
 * Loader & In-Memory Cache untuk Kamus Moderasi Global dari PostgreSQL (`moderation_lexicons`).
 * Memastikan pemeriksaan tetap cepat (< 0.1 ms setelah cache terisi) sekaligus mendukung update live via Admin API.
 */
export class LexiconCacheLoader {
  /**
   * Mengambil kamus moderasi aktif (prioritas cache memori 60s -> PostgreSQL -> fallback statis).
   */
  static async getActiveLexicons(tx?: Tx): Promise<ModerationLexiconBundle> {
    const now = Date.now();
    if (cachedEntry && now < cachedEntry.expiresAt) {
      return cachedEntry.bundle;
    }

    if (inflightLoad && !tx) {
      return inflightLoad;
    }

    const loadPromise = this.fetchFromDatabase(tx)
      .then((bundle) => {
        cachedEntry = {
          bundle,
          expiresAt: Date.now() + CACHE_TTL_MS,
        };
        return bundle;
      })
      .catch((err) => {
        logger.warn(
          "Gagal memuat kamus moderasi dari database, menggunakan kamus fallback statis",
          { err: err instanceof Error ? err.message : String(err) }
        );
        return cachedEntry?.bundle ?? getDefaultLexicons();
      })
      .finally(() => {
        if (!tx) inflightLoad = null;
      });

    if (!tx) {
      inflightLoad = loadPromise;
    }

    return loadPromise;
  }

  /**
   * Menghapus cache memori agar perubahan dari panel Admin langsung berlaku pada pesan berikutnya.
   */
  static invalidate(): void {
    cachedEntry = null;
  }

  private static async fetchFromDatabase(tx?: Tx): Promise<ModerationLexiconBundle> {
    const runQuery = async (runner: Tx) => {
      return await runner<{
        term: string;
        category: ModerationCategory;
        requires_ai_check: boolean;
      }[]>`
        SELECT term, category, requires_ai_check
        FROM moderation_lexicons
        WHERE is_active = true
        ORDER BY category ASC, term ASC;
      `;
    };

    const rows = tx ? await runQuery(tx) : await withSystemContext(runQuery);

    if (!rows || rows.length === 0) {
      return getDefaultLexicons();
    }

    const bundle: ModerationLexiconBundle = {
      sara: [],
      profanity: [],
      spam: [],
      aiCheckTerms: [],
    };

    for (const row of rows) {
      if (row.category === "sara") bundle.sara.push(row.term);
      else if (row.category === "profanity") bundle.profanity.push(row.term);
      else if (row.category === "spam") bundle.spam.push(row.term);

      if (row.requires_ai_check) {
        bundle.aiCheckTerms!.push(row.term);
      }
    }

    return bundle;
  }
}
