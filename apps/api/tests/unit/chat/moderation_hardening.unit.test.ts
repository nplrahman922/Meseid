import { describe, expect, it } from "bun:test";
import {
  InspectContentAction,
  LexiconCacheLoader,
  TextNormalizer,
  WarningFormatter,
} from "../../../src/modules/chat/moderation";

describe("Group & Content Moderation Hardening", () => {
  it("keeps backward-compatible leetspeak normalization", () => {
    expect(TextNormalizer.normalize("@njing lo!")).toContain("anjing");
  });

  it("does NOT trigger false positives on benign numbers, punctuation, or substrings", () => {
    const cleanMessages = [
      "Tolong catat kode 741 ya",
      "Iya ta! Benar sekali",
      "Santai aja kak, pesanan lagi diproses",
      "Silakan masuk grup dulu",
      "Mau beli kopen botol 2 dus",
      "Beli rice cook sama panci",
      "Yuk coba bikin laporan harian",
      "Total harga 50rb ya, kode @741",
    ];

    for (const msg of cleanMessages) {
      const res = InspectContentAction.execute({
        text: msg,
        senderName: "Budi",
        isGroup: true,
      });
      expect(res.isViolation).toBe(false);
    }
  });

  it("catches obfuscated profanity, split words, symbols, affixes, and depo digits", () => {
    const badMessages = [
      { text: "dasar babbii", expectedWord: "babi" },
      { text: "dasar anjjiinngg", expectedWord: "anjing" },
      { text: "dasar an jing", expectedWord: "anjing" },
      { text: "dasar ba bi", expectedWord: "babi" },
      { text: "dasar a*n*j*i*n*g", expectedWord: "anjing" },
      { text: "dasar b.a.b.i", expectedWord: "babi" },
      { text: "anjingnya keterlaluan", expectedWord: "anjing" },
      { text: "yuk depo 10k langsung cair", expectedWord: "depo 10k" },
      { text: "main s l o t g a c o r yuk", expectedWord: "slot gacor" },
      { text: "b4b1 lo", expectedWord: "babi" },
    ];

    for (const item of badMessages) {
      const res = InspectContentAction.execute({
        text: item.text,
        senderName: "Pelanggar",
        isGroup: true,
      });
      expect(res.isViolation).toBe(true);
      expect(res.matchedWord).toBe(item.expectedWord);
    }
  });

  it("detects Indonesian slang profanity abbreviations without breaking benign 'cook'", () => {
    for (const slang of ["ajg", "bgst", "kntl", "ngtd", "goblog", "cok", "cokk"]) {
      const res = InspectContentAction.execute({
        text: `dasar ${slang}`,
        senderName: "User",
        isGroup: true,
      });
      expect(res.isViolation).toBe(true);
    }
  });

  it("bypasses ALL moderation when moderationEnabled is false (group toggle off)", () => {
    const res = InspectContentAction.execute({
      text: "anjing bangsat slot gacor depo 10k kata-custom-terlarang",
      senderName: "User",
      isGroup: true,
      customBannedWords: ["kata-custom-terlarang"],
      moderationEnabled: false,
    });
    expect(res.isViolation).toBe(false);
  });

  it("supports dynamic DB lexicon bundles (add new trend word / disable old word)", () => {
    const customBundle = {
      sara: [],
      profanity: ["kata-tren-baru"],
      spam: [],
    };

    const hitNew = InspectContentAction.execute({
      text: "jangan ngomong kata-tren-baru di sini",
      senderName: "Reno",
      isGroup: true,
      lexicons: customBundle,
    });
    expect(hitNew.isViolation).toBe(true);
    expect(hitNew.matchedWord).toBe("kata-tren-baru");

    const disabledOld = InspectContentAction.execute({
      text: "dasar cok",
      senderName: "Reno",
      isGroup: true,
      lexicons: customBundle,
    });
    expect(disabledOld.isViolation).toBe(false);
  });

  it("sanitizes colons inside senderName when formatting warnings", () => {
    const warning = WarningFormatter.formatWarning("profanity", "Toko: Budi");
    expect(warning).toContain("@Toko Budi:");
    expect(warning).not.toContain("@Toko: Budi:");
  });

  it("falls back safely to default lexicons when database is unavailable", async () => {
    LexiconCacheLoader.invalidate();
    const bundle = await LexiconCacheLoader.getActiveLexicons();
    expect(bundle.profanity).toContain("ajg");
    expect(bundle.sara).toContain("kafir");
    expect(bundle.spam).toContain("slot gacor");
  });
});
