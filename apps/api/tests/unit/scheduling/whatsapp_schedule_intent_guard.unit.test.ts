import { describe, expect, it } from "bun:test";
import { ScheduleTimeParser } from "../../../src/modules/chat/pipeline/schedule-time.parser";
import {
  detectAiScheduleHallucinationText,
  extractScheduleFromAiProse,
} from "../../../src/modules/chat/pipeline/schedule-draft-prose.parser";
import { ScheduleHallucinationInterceptor } from "../../../src/modules/chat/pipeline/schedule-hallucination.interceptor";
import { resolveOwnerSalutation } from "../../../src/modules/chat/pipeline/owner-salutation.resolver";
import { resolveInboundPersistMetadata } from "../../../src/modules/chat/pipeline/schedule-reply-metadata.helper";

describe("WhatsApp Schedule Intent, Relative Time & Anti-Hallucination Guard", () => {
  it("Memparsing waktu relatif '1 jam lagi' dan '1 jam kedepan' beserta judul eksplisit", () => {
    const ref = new Date("2026-11-14T08:00:00.000Z");

    const p1 = ScheduleTimeParser.parseDateTimeRange(
      "Oke tolong aturkan aku jadwal meeting 1 jam lagi Dari sekarang nama agenda : Test fallback",
      ref,
      "Asia/Makassar"
    );
    expect(p1).not.toBeNull();
    expect(p1?.startAt).toBe("2026-11-14T09:00:00.000Z");
    expect(p1?.endAt).toBe("2026-11-14T10:00:00.000Z");
    expect(p1?.extractedTitle).toBe("Test fallback");

    const p2 = ScheduleTimeParser.parseDateTimeRange(
      "Jadwakan testfallback 1 jam kedepan",
      ref,
      "Asia/Makassar"
    );
    expect(p2).not.toBeNull();
    expect(p2?.startAt).toBe("2026-11-14T09:00:00.000Z");
    expect(p2?.extractedTitle).toBe("Testfallback");
  });

  it("Mendeteksi dan mengekstrak draf prosa AI serta memblokir klaim sinkronisasi palsu", () => {
    const aiDraft =
      "Pagi Tuan Muda! Berikut draf agenda:\n1. *Judul*: Test Fallback\n2. *Tanggal & Waktu*: Sabtu, 14 November 2026, 17:00–18:00 WITA\n\nIni hanya draf konfirmasi. Apakah ingin saya sinkronkan ke Google Calendar kamu? Silakan jawab *Ya*.";

    const signals = detectAiScheduleHallucinationText(aiDraft);
    expect(signals.hasDraftPrompt).toBe(true);

    const extracted = extractScheduleFromAiProse(
      aiDraft,
      "Jadwakan testfallback 1 jam kedepan",
      "Asia/Makassar",
      new Date("2026-11-14T08:00:00.000Z")
    );
    expect(extracted).not.toBeNull();
    expect(extracted?.title).toBe("Test Fallback");
    expect(extracted?.startAt).toBe("2026-11-14T09:00:00.000Z");

    const fakeSuccess =
      "Tuan Muda, proses validasi Google Calendar berhasil! Agenda Test Fallback telah disinkronkan dan tersimpan di kalender kamu.";
    const rec = ScheduleHallucinationInterceptor.inspectAndRecover(fakeSuccess, "Ya", "Asia/Makassar");
    expect(rec.hasHallucination).toBe(true);
    expect(rec.candidate).toBeUndefined();
  });

  it("Membersihkan placeholder '( Nama Whatsapp )' pada sapaan owner", () => {
    const prompt = "Aturan Khusus: Panggil saya Tuan Muda ( Nama Whatsapp ); Laporkan apa adanya.";
    expect(
      resolveOwnerSalutation({ assistantPersonaPrompt: prompt, ownerName: "EnBee" })
    ).toBe("Tuan Muda EnBee");

    expect(
      resolveOwnerSalutation({ assistantPersonaPrompt: prompt, ownerName: null })
    ).toBe("Tuan Muda");
  });

  it("resolveInboundPersistMetadata menjaga isOwner dan persona tetap akurat untuk jalur jadwal", () => {
    const meta = resolveInboundPersistMetadata({
      isOwner: true,
      persona: "assistant",
      summary: "Penanganan jadwal",
      intent: "schedule_management",
    });
    expect(meta.isOwner).toBe(true);
    expect(meta.persona).toBe("assistant");
    expect(meta.intent).toBe("schedule_management");
  });
});
