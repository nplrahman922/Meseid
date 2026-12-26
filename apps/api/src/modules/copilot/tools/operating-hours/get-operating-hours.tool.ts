import { getJamOperasional } from "../../../owner/jam-operasional/actions/get-jam-operasional.action";
import type { CopilotToolDefinition } from "../tool.types";

export const getOperatingHoursTool: CopilotToolDefinition = {
  name: "operating_hours_get",
  tier: "read",
  targetDomain: "jam-operasional",
  traceLabel: "Membaca Jam Operasional bisnis saat ini",
  description:
    "Membaca jadwal buka/tutup mingguan, daftar tanggal libur/pengecualian, status 24 jam, dan pesan balasan di luar jam operasional.",
  parameters: {
    type: "object",
    properties: {},
    additionalProperties: false,
  },
  async executeRead(ctx) {
    const data = await getJamOperasional(ctx.tx, ctx.ownerId);
    if (!data) {
      return { summary: "Data jam operasional tidak ditemukan", data: null };
    }
    return {
      summary: `Membaca Jam Operasional (${data.timezone})`,
      data,
    };
  },
};
