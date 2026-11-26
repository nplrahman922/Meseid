import { runMaintenanceProcedure, type Tx } from "../../../../db/client";
import type {
  AdminSystemHealthRow,
  AdminSystemLogItem,
  AdminSystemLogLevel,
} from "../ops.types";

const VALID_LEVELS = new Set<AdminSystemLogLevel>([
  "debug",
  "info",
  "warn",
  "error",
  "fatal",
]);

export interface AdminSystemLogsQuery {
  level?: string;
  component?: string;
  search?: string;
  limit?: number | string;
}

export async function listAdminSystemLogsAction(
  tx: Tx,
  query: AdminSystemLogsQuery = {}
) {
  const level = VALID_LEVELS.has(query.level as AdminSystemLogLevel)
    ? (query.level as AdminSystemLogLevel)
    : "all";
  const component = (query.component || "").trim();
  const search = (query.search || "").trim();
  const searchPattern = `%${search}%`;
  const limit = Math.max(1, Math.min(200, Number(query.limit || 80) || 80));

  const healthRows = await tx<any[]>`
    SELECT component, level, error_count, last_occurred_at
    FROM v_admin_system_health
    ORDER BY error_count DESC, last_occurred_at DESC;
  `;

  const componentRows = await tx<{ component: string }[]>`
    SELECT DISTINCT component
    FROM system_logs
    ORDER BY component ASC
    LIMIT 60;
  `;

  const logRows = await tx<any[]>`
    SELECT id, level, component, code, message, metadata, created_at
    FROM system_logs
    WHERE (${level === "all"} OR level = ${level})
      AND (${component === ""} OR component = ${component})
      AND (
        ${search === ""}
        OR message ILIKE ${searchPattern}
        OR code ILIKE ${searchPattern}
        OR component ILIKE ${searchPattern}
      )
    ORDER BY created_at DESC
    LIMIT ${limit};
  `;

  const [totals] = await tx<any[]>`
    SELECT
      count(*)::int AS total_logs,
      count(*) FILTER (WHERE created_at >= now() - interval '24 hours' AND level IN ('error', 'fatal'))::int AS errors_24h,
      count(*) FILTER (WHERE created_at >= now() - interval '24 hours' AND level = 'warn')::int AS warns_24h,
      count(*) FILTER (WHERE created_at < now() - interval '30 days')::int AS older_than_30d
    FROM system_logs;
  `;

  const health24h: AdminSystemHealthRow[] = healthRows.map((r) => ({
    component: String(r.component),
    level: r.level as AdminSystemLogLevel,
    errorCount: Number(r.error_count || 0),
    lastOccurredAt: r.last_occurred_at ? new Date(r.last_occurred_at).toISOString() : null,
  }));

  const items: AdminSystemLogItem[] = logRows.map((r) => ({
    id: String(r.id),
    level: r.level as AdminSystemLogLevel,
    component: String(r.component),
    code: String(r.code),
    message: String(r.message),
    metadata: r.metadata && typeof r.metadata === "object" ? r.metadata : {},
    createdAt: new Date(r.created_at).toISOString(),
  }));

  return {
    health24h,
    components: componentRows.map((r) => String(r.component)),
    items,
    summary: {
      totalLogs: Number(totals?.total_logs || 0),
      errors24h: Number(totals?.errors_24h || 0),
      warns24h: Number(totals?.warns_24h || 0),
      olderThan30d: Number(totals?.older_than_30d || 0),
    },
  };
}

export async function purgeOldLogsAction(
  retentionDaysInput: number | undefined,
  adminId: string | null | undefined,
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>
) {
  const days = Math.max(7, Math.min(365, Math.round(Number(retentionDaysInput ?? 30) || 30)));

  const beforeCount = await runAdminTx(async (tx) => {
    const [row] = await tx<{ cnt: number }[]>`
      SELECT count(*)::int AS cnt
      FROM system_logs
      WHERE created_at < now() - (${days} || ' days')::interval;
    `;
    return Number(row?.cnt || 0);
  });

  // sp_purge_old_logs menjalankan COMMIT per batch secara internal,
  // sehingga WAJIB dipanggil di luar transaksi melalui runMaintenanceProcedure.
  await runMaintenanceProcedure({ procedure: "sp_purge_old_logs", args: [days] });

  await runAdminTx(async (tx) => {
    await tx`
      INSERT INTO admin_audit_log (admin_id, action, reason, metadata)
      VALUES (
        ${adminId || null}::uuid,
        'PURGE_OLD_LOGS',
        ${`Admin membersihkan log sistem lebih lama dari ${days} hari`},
        ${tx.json({ retention_days: days, purged_system_logs: beforeCount })}
      );
    `;
  });

  return {
    retentionDays: days,
    purgedSystemLogs: beforeCount,
  };
}
