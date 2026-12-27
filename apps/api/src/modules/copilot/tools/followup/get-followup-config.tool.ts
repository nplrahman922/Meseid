import { getFollowupConfigAction } from "../../../owner/followup/actions/get-followup-config.action";
import type { CopilotToolDefinition } from "../tool.types";

export const getFollowupConfigTool: CopilotToolDefinition = {
  name: "followup_get_config",
  tier: "read",
  targetDomain: "followup",
  traceLabel: "Membaca pengaturan AI Proactive Follow-Up",
  description:
    "Melihat pengaturan fitur AI Proactive Follow-Up (status aktif/nonaktif, jeda diam jam, skor potensi minimum, batas harian anti-spam, kanal notifikasi owner).",
  parameters: {
    type: "object",
    properties: {},
  },
  async executeRead(ctx) {
    const config = await getFollowupConfigAction(ctx.tx, ctx.ownerId);
    return {
      summary: `AI Proactive Follow-Up saat ini ${config.enabled ? "AKTIF" : "NONAKTIF"} (jeda diam ${config.inactivity_hours} jam, batas ${config.daily_send_limit}/hari).`,
      data: { config },
    };
  },
};
