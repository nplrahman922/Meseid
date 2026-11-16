import type { NormalizedTextVariants } from "./text-normalizer";

/**
 * Pencocok Pola Kata & Frasa Terlarang dengan Word-Boundary Ketat & Imbuhan Aman.
 */
export class PatternMatcher {
  private static escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  /**
   * Memeriksa apakah sebuah pola (kata tunggal atau frasa) cocok pada varian teks yang dinormalisasi.
   */
  static matches(variants: NormalizedTextVariants, rawPattern: string): boolean {
    const pattern = rawPattern.trim().toLowerCase();
    if (!pattern) return false;

    const { standard, rawClean, collapsed, splitJoinedTokens } = variants;

    if (pattern.includes(" ")) {
      return this.matchesPhrase(standard, rawClean, collapsed, pattern);
    }

    return (
      this.matchesSingleWord(standard, pattern) ||
      this.matchesSingleWord(rawClean, pattern) ||
      this.matchesSingleWord(collapsed, pattern) ||
      splitJoinedTokens.includes(pattern)
    );
  }

  private static matchesSingleWord(text: string, word: string): boolean {
    if (!text) return false;
    const escaped = this.escapeRegex(word);
    // Izinkan akhiran posesif umum Indonesia (-nya, -mu, -ku) untuk kata >= 3 huruf
    const suffixPattern = word.length >= 3 && /^[a-z0-9]+$/i.test(word)
      ? "(?:nya|mu|ku)?"
      : "";
    const regex = new RegExp(`(^|[^a-z0-9])${escaped}${suffixPattern}([^a-z0-9]|$)`, "i");
    return regex.test(text);
  }

  private static matchesPhrase(
    standard: string,
    rawClean: string,
    collapsed: string,
    phrase: string
  ): boolean {
    const parts = phrase.split(/\s+/).filter(Boolean).map((p) => this.escapeRegex(p));
    if (parts.length === 0) return false;

    // Cocokkan frasa dengan spasi opsional/separator, tetapi tetap terikat word-boundary di kedua ujung
    // sehingga "kopen botol" tidak akan cocok dengan "open bo".
    const joinedFlexible = parts.join("(?:[\\s._-]*?)");
    const regex = new RegExp(`(^|[^a-z0-9])${joinedFlexible}([^a-z0-9]|$)`, "i");

    return regex.test(standard) || regex.test(rawClean) || regex.test(collapsed);
  }
}
