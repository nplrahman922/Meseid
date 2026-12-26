import { getJamOperasional } from "../../../owner/jam-operasional/actions/get-jam-operasional.action";
import { updateJamOperasional } from "../../../owner/jam-operasional/actions/update-jam-operasional.action";
import type { CopilotDiffChangeItem } from "../../copilot.types";
import type { CopilotToolDefinition } from "../tool.types";

export const updateOperatingHoursTool: CopilotToolDefinition = {
  name: "operating_hours_update",
  tier: "write",
  targetDomain: "jam-operasional",
  traceLabel: "Menyiapkan perubahan Jam Operasional",
  description:
    "Mengusulkan perubahan Jam Operasional (mode 24 jam, jam buka/tutup hari tertentu, tambah tanggal libur/pengecualian, atau pesan otomatis di luar jam buka).",
  parameters: {
    type: "object",
    properties: {
      is24Hours: { type: "boolean", description: "True jika usaha buka 24 jam" },
      dayUpdates: {
        type: "array",
        description: "Daftar pembaruan per hari, misal [{ dayName: 'Minggu', isOpen: false }]",
        items: {
          type: "object",
          properties: {
            dayName: { type: "string" },
            isOpen: { type: "boolean" },
            openTime: { type: "string", description: "Format 24 jam HH:mm" },
            closeTime: { type: "string", description: "Format 24 jam HH:mm" },
          },
          required: ["dayName"],
        },
      },
      addException: {
        type: "object",
        description: "Tambahkan 1 tanggal libur/pengecualian khusus",
        properties: {
          date: { type: "string", description: "YYYY-MM-DD" },
          reason: { type: "string", description: "Alasan libur/jam khusus" },
          isClosedAllDay: { type: "boolean" },
          openTime: { type: "string" },
          closeTime: { type: "string" },
        },
        required: ["date", "reason"],
      },
      outOfHoursEnabled: { type: "boolean" },
      outOfHoursMessage: { type: "string" },
    },
    additionalProperties: false,
  },
  async stageMutation(ctx, args) {
    const current = await getJamOperasional(ctx.tx, ctx.ownerId);
    if (!current) {
      throw new Error("Data jam operasional tidak ditemukan untuk akun Anda.");
    }

    const nextHours = structuredClone(current.business_hours);
    const changes: CopilotDiffChangeItem[] = [];

    if (typeof args.is24Hours === "boolean" && args.is24Hours !== nextHours.is24Hours) {
      changes.push({
        fieldLabel: "Mode Buka 24 Jam",
        before: nextHours.is24Hours ? "Aktif" : "Nonaktif",
        after: args.is24Hours ? "Aktif" : "Nonaktif",
      });
      nextHours.is24Hours = args.is24Hours;
    }

    if (Array.isArray(args.dayUpdates)) {
      for (const upd of args.dayUpdates) {
        const targetDay = String(upd?.dayName || "").trim().toLowerCase();
        const found = nextHours.weekly.find(
          (d) => d.dayName.toLowerCase() === targetDay || d.id.toLowerCase() === targetDay
        );
        if (!found) continue;
        const prevLabel = found.isOpen ? `${found.openTime}–${found.closeTime}` : "Tutup";
        if (typeof upd.isOpen === "boolean") found.isOpen = upd.isOpen;
        if (typeof upd.openTime === "string" && upd.openTime.trim()) found.openTime = upd.openTime.trim();
        if (typeof upd.closeTime === "string" && upd.closeTime.trim()) found.closeTime = upd.closeTime.trim();
        const nextLabel = found.isOpen ? `${found.openTime}–${found.closeTime}` : "Tutup";
        if (prevLabel !== nextLabel) {
          changes.push({ fieldLabel: `Hari ${found.dayName}`, before: prevLabel, after: nextLabel });
        }
      }
    }

    if (args.addException && typeof args.addException === "object" && args.addException.date) {
      const excDate = String(args.addException.date).trim();
      const reason = String(args.addException.reason || "Libur khusus").trim();
      const isClosedAllDay = args.addException.isClosedAllDay !== false;
      nextHours.exceptions.push({
        id: `exc_${Date.now()}`,
        date: excDate,
        dateLabel: excDate,
        reason,
        isClosedAllDay,
        openTime: isClosedAllDay ? null : String(args.addException.openTime || "09:00"),
        closeTime: isClosedAllDay ? null : String(args.addException.closeTime || "17:00"),
      });
      changes.push({
        fieldLabel: `Pengecualian ${excDate}`,
        after: isClosedAllDay ? `Tutup seharian (${reason})` : `${args.addException.openTime}–${args.addException.closeTime} (${reason})`,
      });
    }

    if (typeof args.outOfHoursEnabled === "boolean" && args.outOfHoursEnabled !== nextHours.outOfHours.isEnabled) {
      changes.push({
        fieldLabel: "Pesan Luar Jam Kerja",
        before: nextHours.outOfHours.isEnabled ? "Aktif" : "Nonaktif",
        after: args.outOfHoursEnabled ? "Aktif" : "Nonaktif",
      });
      nextHours.outOfHours.isEnabled = args.outOfHoursEnabled;
    }

    if (typeof args.outOfHoursMessage === "string" && args.outOfHoursMessage.trim() && args.outOfHoursMessage.trim() !== nextHours.outOfHours.message) {
      changes.push({
        fieldLabel: "Isi Pesan Luar Jam Kerja",
        before: nextHours.outOfHours.message,
        after: args.outOfHoursMessage.trim(),
      });
      nextHours.outOfHours.message = args.outOfHoursMessage.trim();
    }

    if (changes.length === 0) {
      throw new Error("Tidak ada perubahan jam operasional yang terdeteksi.");
    }

    return {
      targetDomain: "jam-operasional",
      operationKind: "update",
      summaryTitle: "Perbarui Jam Operasional Bisnis",
      diffPreview: {
        domainLabel: "Jam Operasional",
        operationLabel: "Ubah Jadwal",
        changes,
      },
      sanitizedArgs: {
        business_hours: nextHours,
        auto_reply_enabled: current.auto_reply_enabled,
      },
      beforeSnapshot: {
        business_hours: current.business_hours,
        auto_reply_enabled: current.auto_reply_enabled,
      },
    };
  },
  async applyMutation(ctx, args) {
    const updated = await updateJamOperasional(ctx.tx, ctx.ownerId, {
      business_hours: args.business_hours,
      auto_reply_enabled: args.auto_reply_enabled,
    });
    return {
      afterSnapshot: {
        business_hours: updated.business_hours,
        auto_reply_enabled: updated.auto_reply_enabled,
      },
      detailMessage: "Jam operasional bisnis berhasil diperbarui.",
    };
  },
  async revertMutation(ctx, before) {
    if (!before?.business_hours) {
      throw new Error("Snapshot jam operasional sebelumnya tidak tersedia untuk Undo.");
    }
    await updateJamOperasional(ctx.tx, ctx.ownerId, {
      business_hours: before.business_hours,
      auto_reply_enabled: before.auto_reply_enabled,
    });
    return {
      detailMessage: "Jam operasional dikembalikan ke versi sebelumnya.",
    };
  },
};
