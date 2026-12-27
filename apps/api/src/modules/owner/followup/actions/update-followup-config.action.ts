import type { Tx } from "../../../../db/client";
import {
  normalizeProactiveFollowupConfig,
  type ProactiveFollowupConfig,
} from "../followup.types";
import { getFollowupConfigAction } from "./get-followup-config.action";

export async function updateFollowupConfigAction(
  tx: Tx,
  ownerId: string,
  patch: Partial<ProactiveFollowupConfig>
): Promise<ProactiveFollowupConfig> {
  const current = await getFollowupConfigAction(tx, ownerId);
  const next = normalizeProactiveFollowupConfig({ ...current, ...patch });

  await tx`
    UPDATE bot_configs
    SET proactive_followup_config = ${JSON.stringify(next)}::jsonb,
        updated_at = now()
    WHERE owner_id = ${ownerId}::uuid;
  `;

  return next;
}
