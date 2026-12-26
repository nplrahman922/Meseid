import { getPersonalisasi } from "../../../owner/personalisasi/actions/get-personalisasi.action";
import { updatePersonalisasi } from "../../../owner/personalisasi/actions/update-personalisasi.action";
import { validatePresetTierAccessAction } from "../../../owner/personalisasi/presets/actions/validate-preset-tier-access.action";
import type { CopilotDiffChangeItem } from "../../copilot.types";
import type { CopilotToolDefinition } from "../tool.types";

export const updateBotModelTool: CopilotToolDefinition = {
  name: "ai_model_update_selection",
  tier: "write",
  targetDomain: "persona",
  traceLabel: "Menyiapkan penggantian Model AI Bot",
  description:
    "Mengusulkan penggantian model AI untuk Bot Pelanggan (customerBotModel) dan/atau Asisten Internal (assistantBotModel) menggunakan preset_code atau model_id sah dari hasil ai_model_list_available.",
  parameters: {
    type: "object",
    properties: {
      customerBotModel: {
        type: "string",
        description: "preset_code atau model_id baru untuk Bot Pelanggan (Admin Toko).",
      },
      assistantBotModel: {
        type: "string",
        description: "preset_code atau model_id baru untuk Asisten Internal Owner.",
      },
    },
    additionalProperties: false,
  },
  async stageMutation(ctx, args) {
    const current = await getPersonalisasi(ctx.tx, ctx.ownerId);
    const prevAdminModel = current?.admin_model_id || current?.selected_model_id || null;
    const prevAssistantModel = current?.assistant_model_id || current?.selected_model_id || null;

    const reqCustomer =
      typeof args.customerBotModel === "string" && args.customerBotModel.trim()
        ? args.customerBotModel.trim()
        : null;
    const reqAssistant =
      typeof args.assistantBotModel === "string" && args.assistantBotModel.trim()
        ? args.assistantBotModel.trim()
        : null;

    if (!reqCustomer && !reqAssistant) {
      throw new Error("Tentukan minimal satu model AI yang ingin diubah (customerBotModel atau assistantBotModel).");
    }

    let nextAdminModel = prevAdminModel;
    let nextAssistantModel = prevAssistantModel;
    const changes: CopilotDiffChangeItem[] = [];

    if (reqCustomer) {
      const { preset } = await validatePresetTierAccessAction(ctx.tx, ctx.ownerId, reqCustomer);
      if (preset.allowed_personas === "assistant") {
        throw new Error(`Model '${preset.display_name}' hanya tersedia untuk Asisten Internal, bukan Bot Pelanggan.`);
      }
      nextAdminModel = preset.model_id;
      if (nextAdminModel !== prevAdminModel) {
        changes.push({
          fieldLabel: "Model AI Bot Pelanggan",
          before: prevAdminModel || "(Default Sistem)",
          after: `${preset.display_name} (${preset.model_id})`,
        });
      }
    }

    if (reqAssistant) {
      const { preset } = await validatePresetTierAccessAction(ctx.tx, ctx.ownerId, reqAssistant);
      if (preset.allowed_personas === "admin") {
        throw new Error(`Model '${preset.display_name}' hanya tersedia untuk Bot Pelanggan, bukan Asisten Internal.`);
      }
      nextAssistantModel = preset.model_id;
      if (nextAssistantModel !== prevAssistantModel) {
        changes.push({
          fieldLabel: "Model AI Asisten Internal",
          before: prevAssistantModel || "(Default Sistem)",
          after: `${preset.display_name} (${preset.model_id})`,
        });
      }
    }

    if (changes.length === 0) {
      throw new Error("Model AI yang diminta sudah aktif digunakan saat ini.");
    }

    return {
      targetDomain: "persona",
      operationKind: "update",
      summaryTitle: "Ganti Model AI Bot",
      diffPreview: {
        domainLabel: "Model AI Bot",
        operationLabel: "Ganti Model",
        riskLevel: "standard",
        changes,
      },
      sanitizedArgs: {
        admin_model_id: nextAdminModel,
        assistant_model_id: nextAssistantModel,
        selected_model_id: nextAdminModel ?? current?.selected_model_id ?? null,
      },
      beforeSnapshot: {
        admin_model_id: prevAdminModel,
        assistant_model_id: prevAssistantModel,
        selected_model_id: current?.selected_model_id ?? null,
      },
    };
  },
  async applyMutation(ctx, args) {
    const updated = await updatePersonalisasi(ctx.tx, ctx.ownerId, args);
    return {
      afterSnapshot: {
        admin_model_id: updated.admin_model_id,
        assistant_model_id: updated.assistant_model_id,
        selected_model_id: updated.selected_model_id,
      },
      detailMessage: "Model AI bot berhasil diperbarui.",
    };
  },
  async revertMutation(ctx, before) {
    if (!before) {
      throw new Error("Snapshot model AI sebelumnya tidak tersedia untuk Undo.");
    }
    await updatePersonalisasi(ctx.tx, ctx.ownerId, before);
    return { detailMessage: "Pilihan Model AI bot dikembalikan ke model sebelumnya." };
  },
};
