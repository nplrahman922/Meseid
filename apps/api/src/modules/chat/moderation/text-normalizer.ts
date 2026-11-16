/**
 * Normalizer Teks Anti-Akal-Akalan (Anti-Leetspeak, Anti-Spacing & Anti-Symbol-Split)
 */

const DIGIT_LEET_MAP: Record<string, string> = {
  "4": "a",
  "3": "e",
  "1": "i",
  "0": "o",
  "5": "s",
  "7": "t",
};

const SYMBOL_LEET_MAP: Record<string, string> = {
  "@": "a",
  "^": "a",
  "€": "e",
  "!": "i",
  "|": "i",
  "$": "s",
  "+": "t",
};

export interface NormalizedTextVariants {
  standard: string;
  rawClean: string;
  collapsed: string;
  splitJoinedTokens: string[];
}

const BENIGN_DOUBLE_WORDS = new Set(["cook"]);

function stripInlineObfuscationSeparators(token: string): string {
  // Hapus karakter pemisah acak yang disisipkan di tengah kata (mis: a*n*j*i*n*g, an_jing)
  let cleaned = token.replace(/([a-z0-9@$^€!|+])[*_~`]+(?=[a-z0-9@$^€!|+])/gi, "$1");

  // Gabungkan pemisah '.', '-', '/' hanya jika semua segmennya <= 2 karakter (mis: b.a.b.i, k/o/n/t/o/l, an.ji.ng)
  if (/^[a-z0-9@$^€!|+]+(?:[./-][a-z0-9@$^€!|+]+)+$/i.test(cleaned)) {
    const parts = cleaned.split(/[./-]+/).filter(Boolean);
    if (parts.every((p) => p.length <= 2)) {
      cleaned = parts.join("");
    }
  }

  return cleaned;
}

function normalizeToken(token: string, applyLeet: boolean): string {
  const cleaned = stripInlineObfuscationSeparators(token);
  if (!applyLeet) return cleaned;

  // Jangan ubah angka murni, nomor telepon, atau nominal harga (mis: "741", "0815-1234", "10k", "@741")
  if (
    /^@?\d[\d.,-]*$/.test(cleaned) ||
    /^\d+(?:k|rb|jt|m)[.,!?;:]*$/i.test(cleaned)
  ) {
    return cleaned;
  }

  // Pertahankan tanda baca akhir kata (!, |) agar "iya ta!" tidak berubah menjadi "iya tai"
  const trailingMatch = cleaned.match(/^(.+?)([!|.,?;:]+)$/);
  let core = trailingMatch ? trailingMatch[1] : cleaned;
  const trailing = trailingMatch ? trailingMatch[2] : "";

  for (const [sym, ch] of Object.entries(SYMBOL_LEET_MAP)) {
    core = core.replaceAll(sym, ch);
  }

  // Terapkan leetspeak angka hanya jika kata punya setidaknya satu huruf atau simbol leet
  if (/[a-z]/.test(core)) {
    for (const [digit, ch] of Object.entries(DIGIT_LEET_MAP)) {
      core = core.replaceAll(digit, ch);
    }
  }

  return `${core}${trailing}`;
}

function mergeSingleLetterRuns(text: string): string {
  return text.replace(/\b([a-z0-9](?:[\s._-]+(?=[a-z0-9]\b)[a-z0-9])+)\b/gi, (match) => {
    const letters = match.split(/[\s._-]+/).filter(Boolean);
    if (letters.every((l) => l.length === 1)) {
      return letters.join("");
    }
    return match;
  });
}

function buildSplitJoinedTokens(standard: string): string[] {
  const words = standard
    .split(/[^a-z0-9]+/)
    .filter((w) => /^[a-z]+$/.test(w) && w.length <= 4);

  const joined: string[] = [];
  for (let i = 0; i < words.length; i++) {
    if (i + 1 < words.length) {
      joined.push(`${words[i]}${words[i + 1]}`);
    }
    if (i + 2 < words.length) {
      joined.push(`${words[i]}${words[i + 1]}${words[i + 2]}`);
    }
  }
  return joined;
}

export class TextNormalizer {
  /**
   * Menormalisasi teks mentah menjadi format bersih terstandarisasi untuk dicocokkan dengan kamus.
   */
  static normalize(raw: string): string {
    if (!raw) return "";

    const lowered = raw.toLowerCase();
    const tokens = lowered.split(/(\s+)/);
    let text = tokens
      .map((part) => (/^\s+$/.test(part) ? part : normalizeToken(part, true)))
      .join("");

    text = mergeSingleLetterRuns(text);
    text = text.replace(/([a-z])\1{2,}/g, "$1");

    return text;
  }

  /**
   * Menghasilkan varian teks ternormalisasi untuk menangkap obfuscation ganda tanpa false positive angka.
   */
  static buildVariants(raw: string): NormalizedTextVariants {
    if (!raw) {
      return { standard: "", rawClean: "", collapsed: "", splitJoinedTokens: [] };
    }

    const lowered = raw.toLowerCase();
    const rawClean = mergeSingleLetterRuns(
      lowered
        .split(/(\s+)/)
        .map((part) => (/^\s+$/.test(part) ? part : normalizeToken(part, false)))
        .join("")
    );

    const standard = this.normalize(raw);

    // Reduksi semua huruf berulang >=2 per kata, kecuali kata wajar seperti "cook"
    const collapsed = standard.replace(/\b[a-z]+\b/g, (word) => {
      if (BENIGN_DOUBLE_WORDS.has(word)) return word;
      return word.replace(/([a-z])\1+/g, "$1");
    });

    const splitJoinedTokens = buildSplitJoinedTokens(standard);

    return { standard, rawClean, collapsed, splitJoinedTokens };
  }
}
