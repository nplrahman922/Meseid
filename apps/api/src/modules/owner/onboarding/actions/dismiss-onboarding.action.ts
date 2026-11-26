import { Tx } from "../../../../db/client";

/**
 * Menutup tawaran onboarding pertama kali di Beranda untuk owner tertentu.
 */
export async function dismissOnboardingOffer(
  tx: Tx,
  ownerId: string
): Promise<{ onboardingOfferPending: boolean }> {
  await tx`
    UPDATE owners
    SET onboarding_offer_pending = false,
        updated_at = now()
    WHERE id = ${ownerId}::uuid;
  `;

  return { onboardingOfferPending: false };
}
