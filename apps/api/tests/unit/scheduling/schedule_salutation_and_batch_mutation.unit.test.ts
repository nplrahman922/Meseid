import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { resolveOwnerSalutation } from "../../../src/modules/chat/pipeline/owner-salutation.resolver";
import { extractBatchScheduleCandidates } from "../../../src/modules/chat/pipeline/schedule-batch.helper";
import {
  resolveMutationAction,
  resolveScheduleMutationTargets,
} from "../../../src/modules/chat/pipeline/schedule-batch-mutation.helper";
import {
  buildBatchDeleteConfirmReply,
  buildBatchDeletedScheduleReply,
  buildBatchReminderUpdatedReply,
} from "../../../src/modules/chat/pipeline/schedule-reply-template.util";

describe("MCP Jadwal: Panggilan Personalisasi, Anti False-Batch Metadata, & Multi Hapus/Edit", () => {
  test("1. resolveOwnerSalutation memecah opsi 'atau' / '/' agar tidak gagal >40 char dan jatuh ke 'Bos'", () => {
    const meseidPrompt =
      "Kamu adalah asisten internal pribadi pemilik Bisnis Meseid ID (bidang lainnya). Gaya Bicara: Santai. Aturan Khusus: Panggil saya Tuan Muda atau Raja sang Maharaja (Nama Whatsapp).";

    expect(
      resolveOwnerSalutation({
        assistantPersonaPrompt: meseidPrompt,
        ownerName: null,
        senderName: "Naufal R",
      })
    ).toBe("Tuan Muda");

    expect(
      resolveOwnerSalutation({
        assistantPersonaPrompt: "Aturan Khusus: Panggil saya Pak (Nama Whatsapp) / Bos Besar.",
        ownerName: null,
        senderName: "Naufal",
      })
    ).toBe("Pak Naufal");
  });

  test("2. extractBatchScheduleCandidates tidak salah mengira bullet metadata (• Waktu / • Pengingat) sebagai 2 jadwal", () => {
    const aiReplyWithMetadataBullets = [
      "Siap Tuan Muda! Berikut draf agenda Anda:",
      "• Acara: Waktunya Bangun",
      "• Waktu: Senin, 30 Nov 2026, 06.00 - 07.00 Asia/Singapore",
      "• Pengingat: 10 menit sebelumnya (05.50) & tepat waktu (06.00)",
    ].join("\n");

    const candidates = extractBatchScheduleCandidates({
      aiSchedule: {
        action: "create",
        title: "Waktunya Bangun",
        start_at: "2026-11-30T06:00:00+08:00",
        end_at: "2026-11-30T07:00:00+08:00",
      },
      aiSchedules: null,
      aiReply: aiReplyWithMetadataBullets,
      userMessage: "tolong jadwalkan aku jadwal dengan judul waktunya bangun , besok jam 6 pagi ya",
      timeZone: "Asia/Singapore",
      referenceDate: new Date("2026-11-29T13:27:00Z"),
    });

    expect(candidates).toEqual([]);
  });

  test("3. resolveScheduleMutationTargets mendukung multi-hapus & multi-edit dari aiSchedules, judul gabungan, pesan user, dan 'semua jadwal'", () => {
    const active = [
      {
        id: "sched-1",
        title: "Waktunya Bangun",
        start_at: new Date("2026-11-29T22:00:00.000Z"),
        end_at: new Date("2026-11-29T23:00:00.000Z"),
      },
      {
        id: "sched-2",
        title: "Makan Siang",
        start_at: new Date("2026-11-30T04:00:00.000Z"),
        end_at: new Date("2026-11-30T05:00:00.000Z"),
      },
      {
        id: "sched-3",
        title: "Rapat Tim Produk",
        start_at: new Date("2026-11-30T08:00:00.000Z"),
        end_at: new Date("2026-11-30T09:00:00.000Z"),
      },
    ];

    // Kasus A: LLM hanya isi 1 target di aiSchedule, tapi user minta hapus 2 agenda ("makan siang dan bangun pagi")
    const fromUserMsg = resolveScheduleMutationTargets({
      schedules: active,
      action: "delete",
      aiSchedule: { action: "delete", target_title: "Makan Siang" },
      aiSchedules: null,
      userMessage: "oke sekarang hapus jadwal makan siang dan bangun pagi ya apakah bisa ?",
    });
    expect(fromUserMsg.map((s) => s.id)).toEqual(["sched-2", "sched-1"]);

    // Kasus B: LLM mengisi array schedules dengan 2 aksi edit_reminder
    expect(
      resolveMutationAction(null, [
        { action: "edit_reminder", target_title: "Makan Siang", reminder_minutes: [20] },
        { action: "edit_reminder", target_title: "Rapat Tim", reminder_minutes: [20] },
      ])
    ).toBe("edit_reminder");

    const fromBatchArray = resolveScheduleMutationTargets({
      schedules: active,
      action: "edit_reminder",
      aiSchedule: null,
      aiSchedules: [
        { action: "edit_reminder", target_title: "Makan Siang", reminder_minutes: [20] },
        { action: "edit_reminder", target_title: "Rapat Tim", reminder_minutes: [20] },
      ],
      userMessage: "ubah pengingat makan siang dan rapat tim jadi 20 menit",
    });
    expect(fromBatchArray.map((s) => s.id)).toEqual(["sched-2", "sched-3"]);

    // Kasus C: Perintah "hapus semua jadwal"
    const allTargets = resolveScheduleMutationTargets({
      schedules: active,
      action: "delete",
      aiSchedule: { action: "delete", target_title: "semua" },
      userMessage: "hapus semua jadwal besok",
    });
    expect(allTargets.map((s) => s.id)).toEqual(["sched-1", "sched-2", "sched-3"]);
  });

  test("4. Template balasan batch hapus & edit pengingat memakai panggilan personalisasi + patuh batas 400 baris", () => {
    const confirmMsg = buildBatchDeleteConfirmReply({
      salutation: "Tuan Muda",
      items: [
        { title: "Makan Siang", startAt: "2026-11-30T04:00:00.000Z", endAt: "2026-11-30T05:00:00.000Z" },
        { title: "Waktunya Bangun", startAt: "2026-11-29T22:00:00.000Z", endAt: "2026-11-29T23:00:00.000Z" },
      ],
      timeZone: "Asia/Singapore",
    });
    expect(confirmMsg).toContain("Konfirmasi Hapus 2 Jadwal Sekaligus");
    expect(confirmMsg).toContain("Tuan Muda");
    expect(confirmMsg).not.toContain("Bos");

    const deletedMsg = buildBatchDeletedScheduleReply({
      salutation: "Tuan Muda",
      deleted: [{ title: "Makan Siang" }, { title: "Waktunya Bangun" }],
    });
    expect(deletedMsg).toContain("2 Jadwal Berhasil Dihapus!");
    expect(deletedMsg).toContain("Baik Tuan Muda");

    const remMsg = buildBatchReminderUpdatedReply({
      salutation: "Tuan Muda",
      items: [
        {
          title: "Makan Siang",
          startAt: "2026-11-30T04:00:00.000Z",
          endAt: "2026-11-30T05:00:00.000Z",
          reminderSummary: "20 menit sebelumnya (Custom) + tepat jam mulai",
        },
        {
          title: "Waktunya Bangun",
          startAt: "2026-11-29T22:00:00.000Z",
          endAt: "2026-11-29T23:00:00.000Z",
          reminderSummary: "20 menit sebelumnya (Custom) + tepat jam mulai",
        },
      ],
      timeZone: "Asia/Singapore",
    });
    expect(remMsg).toContain("Pengingat 2 Jadwal Diperbarui!");
    expect(remMsg).toContain("Siap Tuan Muda");

    const files = [
      "../../../src/modules/chat/pipeline/owner-salutation.resolver.ts",
      "../../../src/modules/chat/pipeline/schedule-batch.helper.ts",
      "../../../src/modules/chat/pipeline/schedule-batch-mutation.helper.ts",
      "../../../src/modules/chat/pipeline/schedule-owner-ai.executor.ts",
      "../../../src/modules/chat/pipeline/schedule-owner-confirmation.handler.ts",
      "../../../src/modules/chat/pipeline/schedule-reply-template.util.ts",
      "../../../src/adapters/ai/extractor/chat-extractor.ts",
    ];
    for (const rel of files) {
      const lines = fs.readFileSync(path.resolve(__dirname, rel), "utf8").split("\n").length;
      expect(lines).toBeLessThanOrEqual(400);
    }
  });
});
