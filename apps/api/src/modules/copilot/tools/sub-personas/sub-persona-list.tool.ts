import { getPersonaFactorTreeAction } from "../../../owner/personalisasi/sub-personas/actions/get-persona-factor-tree.action";
import type { CopilotToolDefinition } from "../tool.types";

export const subPersonaListTool: CopilotToolDefinition = {
  name: "sub_persona_list",
  tier: "read",
  targetDomain: "persona",
  traceLabel: "Membaca Peta Pohon Sub-Persona saat ini",
  description:
    "Membaca struktur Pohon Faktor Sub-Persona milik owner (2 Induk Mutlak: Owner/assistant dan Admin Toko/admin, daftar cabang sub-persona, KB khusus, dan anggota nomor/grup).",
  parameters: {
    type: "object",
    properties: {},
    additionalProperties: false,
  },
  async executeRead(ctx) {
    const tree = await getPersonaFactorTreeAction(ctx.tx, ctx.ownerId);
    const totalSubs =
      tree.roots.assistant.sub_personas.length + tree.roots.admin.sub_personas.length;
    return {
      summary: `Membaca Peta Pohon Persona (${totalSubs} sub-persona aktif)`,
      data: tree,
    };
  },
};
