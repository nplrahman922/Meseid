import type { Tx } from "../../../../db/client";
import type { UnsuspendOwnerResult } from "../governance.types";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function unsuspendOwnerAction(
  tx: Tx,
  ownerId: string,
  rawReason: string
): Promise<UnsuspendOwnerResult> {
  if (!UUID_REGEX.test(ownerId)) {
    throw new Error("Format ownerId tidak valid.");
  }

  const reason = (rawReason || "").trim();
  if (reason.length < 5) {
    throw new Error("Catatan alasan pemulihan akun wajib diisi minimal 5 karakter.");
  }
  if (reason.length > 500) {
    throw new Error("Catatan alasan pemulihan maksimal 500 karakter.");
  }

  const [row] = await tx<{
    id: string;
    business_name: string;
    status: string;
    email: string;
  }[]>`
    SELECT o.id, o.business_name, o.status, u.email
    FROM owners o
    JOIN users u ON u.id = o.user_id
    WHERE o.id = ${ownerId}::uuid
    LIMIT 1;
  `;

  if (!row) {
    throw new Error("Tenant owner tidak ditemukan.");
  }
  if (row.status !== "suspended") {
    throw new Error(`Akun '${row.business_name}' saat ini sudah berstatus aktif.`);
  }

  await tx`SELECT fn_unsuspend_owner(${ownerId}::uuid, ${reason});`;

  return {
    ownerId,
    businessName: row.business_name,
    email: row.email,
    status: "active",
    reason,
  };
}
