import type { Tx } from "../../../../db/client";
import { errorResponse } from "../../../../logs";
import { exportOwnerDataAction } from "../actions/export-account-data.action";

/**
 * Controller untuk GET /api/owner/account/export (UU PDP Portabilitas Data Pasal 13)
 */
export async function exportOwnerAccountController({
  owner,
  user,
  runOwnerTx,
  set,
}: {
  owner: { id: string };
  user: { id: string; email: string; role: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  set: { status?: number | string };
}) {
  try {
    const { zipBuffer, filename } = await runOwnerTx(async (tx) => {
      return await exportOwnerDataAction({ tx, ownerId: owner.id, user });
    });

    return new Response(new Uint8Array(zipBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
        "X-Export-Filename": filename,
      },
    });
  } catch (err: any) {
    return errorResponse(set, "ACCOUNT_EXPORT_FAILED", `Gagal mengekspor data akun: ${err?.message || "unknown error"}`, 500);
  }
}
