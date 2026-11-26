import type { Tx } from "../../../../db/client";
import type {
  AdminAlertItem,
  AdminAlertSeverity,
  AdminAlertStatus,
} from "../ops.types";

const VALID_SEVERITIES = new Set<AdminAlertSeverity>(["low", "medium", "high", "critical"]);
const VALID_STATUSES = new Set<AdminAlertStatus>(["open", "acknowledged", "resolved"]);

export async function listAdminAlertsAction(
  tx: Tx,
  query: { status?: string; severity?: string; limit?: number | string } = {}
) {
  const status = VALID_STATUSES.has(query.status as AdminAlertStatus)
    ? (query.status as AdminAlertStatus)
    : "all";
  const severity = VALID_SEVERITIES.has(query.severity as AdminAlertSeverity)
    ? (query.severity as AdminAlertSeverity)
    : "all";
  const limit = Math.max(1, Math.min(200, Number(query.limit || 50) || 50));

  const [summary] = await tx<any[]>`
    SELECT
      count(*)::int AS total_alerts,
      count(*) FILTER (WHERE status = 'open')::int AS open_alerts,
      count(*) FILTER (WHERE status = 'acknowledged')::int AS acknowledged_alerts,
      count(*) FILTER (WHERE status = 'resolved')::int AS resolved_alerts,
      count(*) FILTER (WHERE status = 'open' AND severity = 'critical')::int AS open_critical,
      count(*) FILTER (WHERE status = 'open' AND severity = 'high')::int AS open_high
    FROM alerts;
  `;

  const rows = await tx<any[]>`
    SELECT id, severity, title, description, status, created_at, updated_at
    FROM alerts
    WHERE (${status === "all"} OR status = ${status})
      AND (${severity === "all"} OR severity = ${severity})
    ORDER BY
      CASE status WHEN 'open' THEN 1 WHEN 'acknowledged' THEN 2 ELSE 3 END ASC,
      CASE severity WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END ASC,
      created_at DESC
    LIMIT ${limit};
  `;

  const items: AdminAlertItem[] = rows.map((r) => ({
    id: String(r.id),
    severity: r.severity as AdminAlertSeverity,
    title: String(r.title),
    description: String(r.description),
    status: r.status as AdminAlertStatus,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
  }));

  return {
    items,
    summary: {
      totalAlerts: Number(summary?.total_alerts || 0),
      openAlerts: Number(summary?.open_alerts || 0),
      acknowledgedAlerts: Number(summary?.acknowledged_alerts || 0),
      resolvedAlerts: Number(summary?.resolved_alerts || 0),
      openCritical: Number(summary?.open_critical || 0),
      openHigh: Number(summary?.open_high || 0),
    },
  };
}

export async function createAdminAlertAction(
  tx: Tx,
  input: { severity: AdminAlertSeverity; title: string; description: string },
  adminId?: string | null
): Promise<AdminAlertItem> {
  if (!VALID_SEVERITIES.has(input.severity)) {
    throw new Error("Severity wajib low, medium, high, atau critical.");
  }
  const title = (input.title || "").trim();
  const description = (input.description || "").trim();
  if (!title || !description) {
    throw new Error("Judul dan deskripsi alert wajib diisi.");
  }

  const [created] = await tx<any[]>`
    INSERT INTO alerts (severity, title, description, status)
    VALUES (${input.severity}, ${title.slice(0, 180)}, ${description.slice(0, 1000)}, 'open')
    RETURNING *;
  `;

  await tx`
    INSERT INTO admin_audit_log (admin_id, action, reason, metadata)
    VALUES (
      ${adminId || null}::uuid,
      'CREATE_ALERT',
      ${`Admin mencatat alert: ${title.slice(0, 120)}`},
      ${tx.json({ alert_id: created.id, severity: input.severity })}
    );
  `;

  return {
    id: String(created.id),
    severity: created.severity,
    title: String(created.title),
    description: String(created.description),
    status: created.status,
    createdAt: new Date(created.created_at).toISOString(),
    updatedAt: new Date(created.updated_at).toISOString(),
  };
}

export async function updateAdminAlertStatusAction(
  tx: Tx,
  alertId: string,
  nextStatus: AdminAlertStatus,
  reason?: string,
  adminId?: string | null
): Promise<AdminAlertItem> {
  if (!VALID_STATUSES.has(nextStatus)) {
    throw new Error("Status alert wajib open, acknowledged, atau resolved.");
  }

  const [updated] = await tx<any[]>`
    UPDATE alerts
    SET status = ${nextStatus}, updated_at = NOW()
    WHERE id = ${alertId}::uuid
    RETURNING *;
  `;
  if (!updated) {
    throw new Error("Alert tidak ditemukan.");
  }

  await tx`
    INSERT INTO admin_audit_log (admin_id, action, reason, metadata)
    VALUES (
      ${adminId || null}::uuid,
      'UPDATE_ALERT_STATUS',
      ${reason?.trim() || `Ubah status alert '${updated.title}' menjadi ${nextStatus}`},
      ${tx.json({ alert_id: updated.id, status: nextStatus, severity: updated.severity })}
    );
  `;

  return {
    id: String(updated.id),
    severity: updated.severity,
    title: String(updated.title),
    description: String(updated.description),
    status: updated.status,
    createdAt: new Date(updated.created_at).toISOString(),
    updatedAt: new Date(updated.updated_at).toISOString(),
  };
}
