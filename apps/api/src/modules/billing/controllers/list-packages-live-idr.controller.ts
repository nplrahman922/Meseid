import { withSystemContext } from "../../../db/client";
import { errorResponse, successResponse } from "../../../logs";
import { listPackagesLiveIdrAction } from "../actions/list-packages-live-idr.action";

export async function listPackagesLiveIdrController({
  set,
}: {
  set: { status?: number | string };
}) {
  try {
    const data = await withSystemContext((tx) => listPackagesLiveIdrAction(tx));
    return successResponse({ data }, "Daftar paket langganan & top-up IDR live berhasil diambil");
  } catch (err: any) {
    return errorResponse(set, "LIST_PACKAGES_FAILED", err?.message || "Gagal memuat paket billing", 500);
  }
}
