import { Tx } from "../../../../db/client";
import { successResponse } from "../../../../logs";
import { dismissOnboardingOffer } from "../actions/dismiss-onboarding.action";

/**
 * Controller untuk POST /api/owner/onboarding/dismiss
 * Menandai bahwa owner melewati atau menutup penawaran onboarding pertama kali.
 */
export async function dismissOnboardingController({
  owner,
  runOwnerTx,
}: {
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
}) {
  const result = await runOwnerTx(async (tx) => {
    return await dismissOnboardingOffer(tx, owner.id);
  });

  return successResponse(result, "Penawaran onboarding berhasil ditutup.");
}
