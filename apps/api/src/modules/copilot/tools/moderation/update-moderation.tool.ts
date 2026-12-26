import { getPersonalisasi } from "../../../owner/personalisasi/actions/get-personalisasi.action";
import { updatePersonalisasi } from "../../../owner/personalisasi/actions/update-personalisasi.action";
import type { CopilotDiffChangeItem } from "../../copilot.types";
import type { CopilotToolDefinition } from "../tool.types";

function normalizeWords(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of val) {
    const clean = String(item || "").trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out.slice(0, 100);
}

export const updateModerationTool: CopilotToolDefinition = {
  name: "moderation_update_config",
  tier: "write",
  targetDomain: "kanal",
  traceLabel: "Menyiapkan perubahan Moderasi & Anti-Kata Kasar",
  description:
    "Mengusulkan perubahan fitur blocking perkataan kasar / moderasi (aktifkan/matikan, ubah mode smart_ai atau strict, ubah instruksi, atau tambah/hapus daftar kata terlarang). Hanya kirim field yang ingin diubah.",
  parameters: {
    type: "object",
    properties: {
      groupModerationEnabled: {
        type: "boolean",
        description: "true untuk menyalakan fitur blocking kata kasar/moderasi, false untuk mematikannya.",
      },
      groupModerationMode: {
        type: "string",
        enum: ["smart_ai", "strict"],
        description: "Mode moderasi: 'smart_ai' (deteksi kontekstual AI) atau 'strict' (ketat berdasarkan daftar kata).",
      },
      groupModerationInstructions: {
        type: "string",
        description: "Instruksi tambahan moderasi (kirim string kosong untuk mengosongkan).",
      },
      addBannedWords: {
        type: "array",
        items: { type: "string" },
        description: "Kata-kata baru yang ingin DITAMBAHKAN ke daftar banned_words tanpa menghapus yang lama.",
      },
      removeBannedWords: {
        type: "array",
        items: { type: "string" },
        description: "Kata-kata yang ingin DIHAPUS dari daftar banned_words.",
      },
      replaceBannedWords: {
        type: "array",
        items: { type: "string" },
        description: "Ganti seluruh daftar banned_words (hanya pakai jika user memang minta mengganti total).",
      },
    },
    additionalProperties: false,
  },
  async stageMutation(ctx, args) {
    const current = await getPersonalisasi(ctx.tx, ctx.ownerId);
    const prevEnabled = current?.group_moderation_enabled ?? true;
    const prevMode: "smart_ai" | "strict" = current?.group_moderation_mode || "smart_ai";
    const prevInstructions = current?.group_moderation_instructions || null;
    const prevWords = normalizeWords(current?.banned_words || []);

    const nextEnabled =
      typeof args.groupModerationEnabled === "boolean"
        ? args.groupModerationEnabled
        : prevEnabled;
    const nextMode: "smart_ai" | "strict" =
      args.groupModerationMode === "smart_ai" || args.groupModerationMode === "strict"
        ? args.groupModerationMode
        : prevMode;
    const nextInstructions =
      typeof args.groupModerationInstructions === "string"
        ? args.groupModerationInstructions.trim().slice(0, 1000) || null
        : prevInstructions;

    let nextWords = [...prevWords];
    if (Array.isArray(args.replaceBannedWords)) {
      nextWords = normalizeWords(args.replaceBannedWords);
    } else {
      if (Array.isArray(args.addBannedWords)) {
        nextWords = normalizeWords([...nextWords, ...args.addBannedWords]);
      }
      if (Array.isArray(args.removeBannedWords)) {
        const dropSet = new Set(
          args.removeBannedWords.map((w: unknown) => String(w || "").trim().toLowerCase())
        );
        nextWords = nextWords.filter((w) => !dropSet.has(w.toLowerCase()));
      }
    }

    const changes: CopilotDiffChangeItem[] = [];
    if (nextEnabled !== prevEnabled) {
      changes.push({
        fieldLabel: "Status Blocking Kata Kasar",
        before: prevEnabled ? "Aktif" : "Nonaktif",
        after: nextEnabled ? "Aktif" : "Nonaktif",
      });
    }
    if (nextMode !== prevMode) {
      changes.push({
        fieldLabel: "Mode Moderasi",
        before: prevMode === "smart_ai" ? "Smart AI (Kontekstual)" : "Strict (Kata Terlarang)",
        after: nextMode === "smart_ai" ? "Smart AI (Kontekstual)" : "Strict (Kata Terlarang)",
      });
    }
    if ((nextInstructions || "") !== (prevInstructions || "")) {
      changes.push({
        fieldLabel: "Instruksi Moderasi",
        before: prevInstructions || "(Kosong)",
        after: nextInstructions || "(Kosong)",
      });
    }
    if (nextWords.join(", ") !== prevWords.join(", ")) {
      changes.push({
        fieldLabel: "Daftar Kata Terlarang",
        before: prevWords.length > 0 ? prevWords.join(", ") : "(Kosong)",
        after: nextWords.length > 0 ? nextWords.join(", ") : "(Kosong)",
      });
    }

    if (changes.length === 0) {
      throw new Error("Tidak ada perubahan konfigurasi moderasi yang terdeteksi.");
    }

    return {
      targetDomain: "kanal",
      operationKind: "update",
      summaryTitle: "Perbarui Moderasi & Anti-Kata Kasar",
      diffPreview: {
        domainLabel: "Moderasi & Kata Kasar",
        operationLabel: "Ubah Konfigurasi",
        riskLevel: "standard",
        changes,
      },
      sanitizedArgs: {
        group_moderation_enabled: nextEnabled,
        group_moderation_mode: nextMode,
        group_moderation_instructions: nextInstructions,
        banned_words: nextWords,
      },
      beforeSnapshot: {
        group_moderation_enabled: prevEnabled,
        group_moderation_mode: prevMode,
        group_moderation_instructions: prevInstructions,
        banned_words: prevWords,
      },
    };
  },
  async applyMutation(ctx, args) {
    const updated = await updatePersonalisasi(ctx.tx, ctx.ownerId, args);
    return {
      afterSnapshot: {
        group_moderation_enabled: updated.group_moderation_enabled,
        group_moderation_mode: updated.group_moderation_mode,
        group_moderation_instructions: updated.group_moderation_instructions,
        banned_words: updated.banned_words,
      },
      detailMessage: "Konfigurasi moderasi & blocking kata kasar berhasil diperbarui.",
    };
  },
  async revertMutation(ctx, before) {
    if (!before) {
      throw new Error("Snapshot konfigurasi moderasi sebelumnya tidak tersedia untuk Undo.");
    }
    await updatePersonalisasi(ctx.tx, ctx.ownerId, before);
    return {
      detailMessage: "Konfigurasi moderasi dikembalikan ke versi sebelumnya.",
    };
  },
};
