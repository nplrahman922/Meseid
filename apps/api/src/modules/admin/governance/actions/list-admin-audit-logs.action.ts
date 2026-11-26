import type { Tx } from "../../../../db/client";
import type { AdminAuditLogItem, AdminAuditLogsQuery } from "../governance.types";

export async function listAdminAuditLogsAction(
  tx: Tx,
  query: AdminAuditLogsQuery = {}
) {
  const action = (query.action || "").trim();
  const search = (query.search || "").trim();
  const searchPattern = `%${search}%`;
  const limit = Math.max(1, Math.min(100, Number(query.limit || 30) || 30));
  const page = Math.max(1, Number(query.page || 1) || 1);
  const offset = (page - 1) * limit;

  const actionRows = await tx<{ action: string }[]>`
    SELECT DISTINCT action
    FROM admin_audit_log
    ORDER BY action ASC
    LIMIT 60;
  `;

  const [countRow] = await tx<{ total: number }[]>`
    SELECT count(*)::int AS total
    FROM admin_audit_log aal
    LEFT JOIN users au ON au.id = aal.admin_id
    LEFT JOIN owners o ON o.id = aal.target_owner_id
    WHERE (${action === "" || action === "all"} OR aal.action = ${action})
      AND (
        ${search === ""}
        OR aal.action ILIKE ${searchPattern}
        OR aal.reason ILIKE ${searchPattern}
        OR COALESCE(au.email, '') ILIKE ${searchPattern}
        OR COALESCE(o.business_name, '') ILIKE ${searchPattern}
      );
  `;

  const rows = await tx<any[]>`
    SELECT
      aal.id,
      aal.action,
      aal.admin_id,
      au.email AS admin_email,
      aal.target_owner_id,
      o.business_name AS target_business_name,
      aal.reason,
      aal.metadata,
      aal.created_at
    FROM admin_audit_log aal
    LEFT JOIN users au ON au.id = aal.admin_id
    LEFT JOIN owners o ON o.id = aal.target_owner_id
    WHERE (${action === "" || action === "all"} OR aal.action = ${action})
      AND (
        ${search === ""}
        OR aal.action ILIKE ${searchPattern}
        OR aal.reason ILIKE ${searchPattern}
        OR COALESCE(au.email, '') ILIKE ${searchPattern}
        OR COALESCE(o.business_name, '') ILIKE ${searchPattern}
      )
    ORDER BY aal.created_at DESC
    LIMIT ${limit}
    OFFSET ${offset};
  `;

  const total = Number(countRow?.total || 0);
  const items: AdminAuditLogItem[] = rows.map((r) => ({
    id: String(r.id),
    action: String(r.action),
    adminId: r.admin_id ? String(r.admin_id) : null,
    adminEmail: r.admin_email ? String(r.admin_email) : null,
    targetOwnerId: r.target_owner_id ? String(r.target_owner_id) : null,
    targetBusinessName: r.target_business_name ? String(r.target_business_name) : null,
    reason: String(r.reason || ""),
    metadata: r.metadata && typeof r.metadata === "object" ? r.metadata : {},
    createdAt: new Date(r.created_at).toISOString(),
  }));

  return {
    items,
    availableActions: actionRows.map((r) => String(r.action)),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}
