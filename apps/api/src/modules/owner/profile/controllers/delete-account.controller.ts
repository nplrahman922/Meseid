import { Tx } from "../../../../db/client";
import { SESSION_COOKIE_NAME } from "../../../../lib/session";
import { handleErasureConfirmationMissing, logOwnerErasureExecuted, successResponse } from "../../../../logs";
import {
  cleanupOwnerExternalArtifacts,
  collectOwnerErasureCleanupTargets,
  type OwnerErasureCleanupTargets,
} from "../actions/cleanup-owner-artifacts.action";
import { deleteOwnerData } from "../actions/delete-account.action";

/**
 * Controller untuk DELETE /api/owner/account (UU PDP Right to Erasure)
 */
export async function deleteOwnerAccountController({
  body,
  owner,
  runOwnerTx,
  cookie,
  set,
}: {
  body: { confirm: string };
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  cookie: Record<string, any>;
  set: { status?: number | string };
}) {
  const rawConfirm = String(body?.confirm || "").trim();
  if (!rawConfirm) {
    return handleErasureConfirmationMissing(set, owner.id);
  }

  let targets: OwnerErasureCleanupTargets | null = null;
  let confirmed = false;

  await runOwnerTx(async (tx) => {
    targets = await collectOwnerErasureCleanupTargets(tx, owner.id);
    const expectedBizPhrase = targets.businessName.trim()
      ? `HAPUS ${targets.businessName.trim().toUpperCase()}`
      : "";
    confirmed =
      rawConfirm === "HAPUS_DATA_SAYA" ||
      (expectedBizPhrase.length > 0 && rawConfirm === expectedBizPhrase);

    if (!confirmed) {
      return;
    }

    await deleteOwnerData(tx, owner.id);
  });

  if (!confirmed) {
    return handleErasureConfirmationMissing(set, owner.id);
  }

  if (targets) {
    await cleanupOwnerExternalArtifacts(owner.id, targets);
  }

  cookie[SESSION_COOKIE_NAME]?.remove();

  logOwnerErasureExecuted(owner.id);

  return successResponse(
    undefined,
    "Seluruh data akun Anda telah berhasil dihapus sesuai UU PDP."
  );
}
