import type { Tx } from "../../../../db/client";
import {
  normalizeProactiveFollowupConfig,
  type ProactiveFollowupConfig,
} from "../followup.types";

export async function getFollowupConfigAction(
  tx: Tx,
  ownerId: string
): Promise<ProactiveFollowupConfig> {
  const [row] = await tx<{ proactive_followup_config: unknown }[]>`
    SELECT proactive_followup_config
    FROM bot_configs
    WHERE owner_id = ${ownerId}::uuid
    LIMIT 1;
  `;

  return normalizeProactiveFollowupConfig(row?.proactive_followup_config);
}
