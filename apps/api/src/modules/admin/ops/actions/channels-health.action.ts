import { withOwnerContext, type Tx } from "../../../../db/client";
import type { AdminChannelHealthRow } from "../ops.types";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listAdminChannelsHealthAction(tx: Tx) {
  // Zero-Knowledge: meseid_admin_ctx hanya membaca kolom non-rahasia (id, owner_id, channel, status)
  const channelRows = await tx<any[]>`
    SELECT
      cc.id AS connection_id,
      cc.owner_id,
      cc.channel AS channel_type,
      cc.status,
      o.business_name,
      o.status AS owner_status,
      u.email
    FROM channel_connections cc
    JOIN owners o ON o.id = cc.owner_id
    JOIN users u ON u.id = o.user_id
    ORDER BY
      CASE cc.status WHEN 'error' THEN 1 WHEN 'disconnected' THEN 2 ELSE 3 END ASC,
      o.business_name ASC,
      cc.channel ASC;
  `;

  const googleRows = await tx<any[]>`
    SELECT
      gc.id AS connection_id,
      gc.owner_id,
      gc.status,
      gc.scopes,
      gc.updated_at,
      o.business_name,
      o.status AS owner_status,
      u.email
    FROM google_connections gc
    JOIN owners o ON o.id = gc.owner_id
    JOIN users u ON u.id = o.user_id
    ORDER BY
      CASE gc.status WHEN 'error' THEN 1 WHEN 'revoked' THEN 2 ELSE 3 END ASC,
      o.business_name ASC;
  `;

  const items: AdminChannelHealthRow[] = [
    ...channelRows.map((r) => ({
      ownerId: String(r.owner_id),
      businessName: String(r.business_name || "-"),
      email: String(r.email || "-"),
      ownerStatus: String(r.owner_status || "active"),
      channelType: (r.channel_type === "telegram" ? "telegram" : "whatsapp") as "whatsapp" | "telegram",
      connectionId: String(r.connection_id),
      status: String(r.status),
      updatedAt: null,
      detailHint:
        r.channel_type === "whatsapp"
          ? `Session owner_${String(r.owner_id).slice(0, 8)}`
          : "Telegram Bot Webhook",
    })),
    ...googleRows.map((r) => {
      const scopes: string[] = Array.isArray(r.scopes) ? r.scopes : [];
      const labels: string[] = [];
      if (scopes.some((s) => s.toLowerCase().includes("calendar"))) labels.push("Calendar");
      if (scopes.some((s) => s.toLowerCase().includes("drive"))) labels.push("Drive");
      return {
        ownerId: String(r.owner_id),
        businessName: String(r.business_name || "-"),
        email: String(r.email || "-"),
        ownerStatus: String(r.owner_status || "active"),
        channelType: "google" as const,
        connectionId: String(r.connection_id),
        status: String(r.status),
        updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : null,
        detailHint: labels.length > 0 ? `Scopes: ${labels.join(", ")}` : "Google OAuth",
      };
    }),
  ];

  const healthyCount = items.filter((i) => i.status === "connected").length;
  const errorCount = items.filter((i) => i.status === "error").length;
  const disconnectedCount = items.length - healthyCount - errorCount;

  return {
    items,
    summary: {
      totalConnections: items.length,
      healthyCount,
      errorCount,
      disconnectedCount,
    },
  };
}

export async function resetStaleChannelAction(
  ownerId: string,
  channelType: "whatsapp" | "telegram" | "google",
  connectionId: string | undefined,
  adminId: string | null | undefined,
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>
) {
  if (!UUID_REGEX.test(ownerId)) {
    throw new Error("Format ownerId tidak valid.");
  }
  if (connectionId && !UUID_REGEX.test(connectionId)) {
    throw new Error("Format connectionId tidak valid.");
  }

  // Pastikan owner ada (read-only lewat meseid_admin_ctx)
  const owner = await runAdminTx(async (tx) => {
    const [row] = await tx<{ id: string; business_name: string }[]>`
      SELECT id, business_name FROM owners WHERE id = ${ownerId}::uuid LIMIT 1;
    `;
    return row || null;
  });
  if (!owner) {
    throw new Error("Tenant owner tidak ditemukan.");
  }

  // Update status secara RLS-scoped ke 1 tenant saja melalui withOwnerContext
  const updatedCount = await withOwnerContext(ownerId, null, async (tx) => {
    if (channelType === "google") {
      const rows = await tx<{ id: string }[]>`
        UPDATE google_connections
        SET status = 'revoked', updated_at = NOW()
        WHERE owner_id = ${ownerId}::uuid
          AND (${!connectionId} OR id = ${connectionId || ownerId}::uuid)
        RETURNING id;
      `;
      return rows.length;
    }

    const rows = await tx<{ id: string }[]>`
      UPDATE channel_connections
      SET status = 'disconnected', updated_at = NOW()
      WHERE owner_id = ${ownerId}::uuid
        AND channel = ${channelType}
        AND (${!connectionId} OR id = ${connectionId || ownerId}::uuid)
      RETURNING id;
    `;
    return rows.length;
  });

  if (updatedCount === 0) {
    throw new Error(`Koneksi kanal '${channelType}' untuk owner ini tidak ditemukan.`);
  }

  const nextStatus = channelType === "google" ? "revoked" : "disconnected";

  await runAdminTx(async (tx) => {
    await tx`
      INSERT INTO admin_audit_log (admin_id, target_owner_id, action, reason, metadata)
      VALUES (
        ${adminId || null}::uuid,
        ${ownerId}::uuid,
        'RESET_STALE_CHANNEL',
        ${`Admin mereset status kanal ${channelType} (${owner.business_name}) ke ${nextStatus}`},
        ${tx.json({ channel_type: channelType, connection_id: connectionId || null, next_status: nextStatus })}
      );
    `;
  });

  return {
    ownerId,
    businessName: owner.business_name,
    channelType,
    nextStatus,
    updatedCount,
  };
}
