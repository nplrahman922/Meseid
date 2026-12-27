import { withSystemContext } from "../../../../db/client";
import { createModuleLogger } from "../../../../logs";
import { getOwnerSubscriptionTierAction } from "../../personalisasi/presets/actions/get-owner-subscription-tier.action";
import { scanOwnerInactiveLeadsAction } from "../actions/scan-owner-inactive-leads.action";

const jobLogger = createModuleLogger("scan-inactive-leads-job");

/**
 * Worker berkala (tiap 15 menit): memindai pelanggan diam untuk semua tenant Pro yang
 * mengaktifkan AI Proactive Follow-Up.
 */
export async function runScanInactiveLeadsJob(): Promise<{
  checkedOwners: number;
  createdTotal: number;
}> {
  return await withSystemContext(async (tx) => {
    const enabledOwners = await tx<{ owner_id: string }[]>`
      SELECT o.id AS owner_id
      FROM owners o
      JOIN users u ON u.id = o.user_id
      JOIN bot_configs bc ON bc.owner_id = o.id
      WHERE o.status = 'active'
        AND u.status = 'active'
        AND COALESCE((bc.proactive_followup_config->>'enabled')::boolean, false) = true
      LIMIT 40;
    `;

    let checkedOwners = 0;
    let createdTotal = 0;

    for (const row of enabledOwners) {
      try {
        const tier = await getOwnerSubscriptionTierAction(tx, row.owner_id);
        if (!tier.is_pro) continue;

        checkedOwners++;
        const res = await scanOwnerInactiveLeadsAction(tx, row.owner_id, {
          maxCandidates: 4,
        });
        createdTotal += res.createdLeads.length;
      } catch (err: any) {
        jobLogger.warn(`Scan follow-up owner ${row.owner_id} gagal: ${err.message}`);
      }
    }

    return { checkedOwners, createdTotal };
  });
}
