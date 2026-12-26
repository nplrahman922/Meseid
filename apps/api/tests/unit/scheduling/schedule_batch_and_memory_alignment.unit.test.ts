import { describe, expect, test } from "bun:test";
import { detectFastScheduleDecision } from "../../../src/modules/chat/pipeline/schedule-owner-fastpath.helper";
import { extractBatchScheduleCandidates } from "../../../src/modules/chat/pipeline/schedule-batch.helper";
import {
  buildBatchDraftScheduleReply,
  buildBatchConfirmedScheduleReply,
} from "../../../src/modules/chat/pipeline/schedule-reply-template.util";

describe("Multi-Schedule (Majemuk), Fast-Path Konfirmasi, & Memory Distiller Model Alignment", () => {
  test("1. detectFastScheduleDecision mengenali persetujuan & pembatalan singkat tanpa panggil LLM", () => {
    expect(detectFastScheduleDecision("Ya")).toBe("confirm");
    expect(detectFastScheduleDecision("oke simpan semua")).toBe("confirm");
    expect(detectFastScheduleDecision("@Asisten ya")).toBe("confirm");
    expect(detectFastScheduleDecision("Batal")).toBe("cancel");
    expect(detectFastScheduleDecision("gak jadi")).toBe("cancel");
    expect(detectFastScheduleDecision("Ubah jamnya jadi jam 5 sore ya")).toBeNull();
  });

  test("2. extractBatchScheduleCandidates mengekstrak array schedules JSON majemuk", () => {
    const candidates = extractBatchScheduleCandidates({
      aiSchedules: [
        {
          action: "create",
          title: "Deadline Spec Driven (Ferhan)",
          start_at: "2026-12-20T22:00:00+08:00",
          end_at: "2026-12-20T23:00:00+08:00",
        },
        {
          action: "create",
          title: "Deadline UI Dashboard (Iben)",
          start_at: "2026-12-22T20:00:00+08:00",
        },
        {
          action: "create",
          title: "Demo Sprint Final",
          start_at: "2026-12-25T15:00:00+08:00",
          end_at: "2026-12-25T17:00:00+08:00",
        },
      ],
      aiReply: "Siap Bos!",
      userMessage: "Aturkan 3 deadline ini",
      timeZone: "Asia/Singapore",
    });

    expect(candidates.length).toBe(3);
    expect(candidates[0].title).toBe("Deadline Spec Driven (Ferhan)");
    expect(candidates[1].title).toBe("Deadline UI Dashboard (Iben)");
    expect(candidates[2].title).toBe("Demo Sprint Final");
  });

  test("3. extractBatchScheduleCandidates fallback mengekstrak daftar poin prosa multi-jadwal", () => {
    const candidates = extractBatchScheduleCandidates({
      aiSchedules: null,
      aiReply: [
        "Berikut timeline pengerjaan tim:",
        "• *20 Des 2026, 22.00*: Deadline Spec Driven (Ferhan)",
        "• *22 Des 2026, 20.00*: Deadline Integrasi API (Ajril)",
      ].join("\n"),
      userMessage: "Oke masukin ke kalender",
      timeZone: "Asia/Singapore",
      referenceDate: new Date("2026-11-27T08:00:00Z"),
    });

    expect(candidates.length).toBe(2);
  });

  test("4. Template balasan draf & konfirmasi majemuk menampilkan seluruh agenda dengan rapi", () => {
    const items = [
      {
        title: "Deadline Spec Driven",
        startAt: "2026-12-20T14:00:00.000Z",
        endAt: "2026-12-20T15:00:00.000Z",
      },
      {
        title: "Deadline Skema Test",
        startAt: "2026-12-22T12:00:00.000Z",
        endAt: "2026-12-22T13:00:00.000Z",
      },
    ];

    const draftReply = buildBatchDraftScheduleReply({
      salutation: "Bos",
      items,
      timeZone: "Asia/Singapore",
      reminderSummary: "10 menit sebelumnya (Default) + tepat jam mulai",
    });
    expect(draftReply).toContain("Konfirmasi Draf 2 Jadwal Sekaligus");
    expect(draftReply).toContain("Deadline Spec Driven");
    expect(draftReply).toContain("Deadline Skema Test");

    const confirmedReply = buildBatchConfirmedScheduleReply({
      salutation: "Bos",
      saved: items.map((i) => ({ ...i, googleSynced: true })),
      timeZone: "Asia/Singapore",
      reminderSummary: "10 menit sebelumnya (Default) + tepat jam mulai",
    });
    expect(confirmedReply).toContain("2 Jadwal Berhasil Dikonfirmasi & Disimpan!");
    expect(confirmedReply).toContain("Seluruh 2 agenda resmi tersimpan");
  });
});
