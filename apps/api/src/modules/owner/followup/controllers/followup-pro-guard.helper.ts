import { withOwnerContext } from "../../../../db/client";
import { getOwnerSubscriptionTierAction } from "../../personalisasi/presets/actions/get-owner-subscription-tier.action";

export async function ensureFollowupProOwner(
  owner: { id: string; userId: string },
  set: { status?: number | string }
): Promise<{ allowed: boolean; response?: any }> {
  const tier = await withOwnerContext(owner.id, owner.userId, (tx) =>
    getOwnerSubscriptionTierAction(tx, owner.id)
  );
  if (!tier.is_pro) {
    set.status = 403;
    return {
      allowed: false,
      response: {
        status: "error",
        code: "PRO_REQUIRED",
        message: "Fitur AI Proactive Follow-Up hanya tersedia untuk akun Paket Pro aktif.",
      },
    };
  }
  return { allowed: true };
}
