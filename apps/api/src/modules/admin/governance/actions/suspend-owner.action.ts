import { withOwnerContext, type Tx } from "../../../../db/client";
import { disconnectTelegramAction } from "../../../bot/actions/disconnect-telegram.action";
import { disconnectWhatsappAction } from "../../../bot/actions/disconnect-whatsapp.action";
import type { SuspendOwnerResult } from "../governance.types";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function suspendOwnerAction(
  ownerId: string,
  rawReason: string,
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>
): Promise<SuspendOwnerResult> {
  if (!UUID_REGEX.test(ownerId)) {
    throw new Error("Format ownerId tidak valid.");
  }

  const reason = (rawReason || "").trim();
  if (reason.length < 10) {
    throw new Error("Alasan penangguhan wajib diisi minimal 10 karakter.");
  }
  if (reason.length > 500) {
    throw new Error("Alasan penangguhan maksimal 500 karakter.");
  }

  const target = await runAdminTx(async (tx) => {
    const [row] = await tx<{
      id: string;
      business_name: string;
      status: string;
      email: string;
      user_role: string;
    }[]>`
      SELECT o.id, o.business_name, o.status, u.email, u.role AS user_role
      FROM owners o
      JOIN users u ON u.id = o.user_id
      WHERE o.id = ${ownerId}::uuid
      LIMIT 1;
    `;

    if (!row) {
      throw new Error("Tenant owner tidak ditemukan.");
    }
    if (row.user_role === "admin") {
      throw new Error("Akun dengan peran Admin tidak dapat ditangguhkan dari panel ini.");
    }
    if (row.status === "suspended") {
      throw new Error(`Akun '${row.business_name}' sudah berstatus ditangguhkan (suspended).`);
    }

    await tx`SELECT fn_suspend_owner(${ownerId}::uuid, ${reason});`;
    return row;
  });

  // Putuskan sesi WhatsApp & Telegram aktif secara real-time melalui RLS tenant owner
  let waDisconnected = false;
  let tgDisconnected = false;

  try {
    await withOwnerContext(ownerId, null, async (ownerTx) => {
      try {
        const waRes = await disconnectWhatsappAction(ownerTx, ownerId);
        waDisconnected = waRes.success;
      } catch {
        waDisconnected = false;
      }
      try {
        const tgRes = await disconnectTelegramAction(ownerTx, ownerId);
        tgDisconnected = tgRes.success;
      } catch {
        tgDisconnected = false;
      }
    });
  } catch {
    // Status DB sudah suspended dan chat pipeline sudah fail-closed; kegagalan gateway tidak membatalkan suspend
  }

  return {
    ownerId,
    businessName: target.business_name,
    email: target.email,
    status: "suspended",
    reason,
    channelsDisconnected: {
      whatsapp: waDisconnected,
      telegram: tgDisconnected,
    },
  };
}
