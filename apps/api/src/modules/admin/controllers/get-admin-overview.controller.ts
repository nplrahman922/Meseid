import {
  logAdminOverviewAccessed,
  handleAdminOperationError,
  successResponse,
} from "../../../logs";
import type { AdminContext } from "../admin.controller";
import {
  getAdminOverviewMetrics,
  normalizeAdminOverviewPeriod,
} from "../actions/get-admin-overview-metrics.action";
import { getAdminServicesHealth } from "../actions/get-admin-services-health.action";

/**
 * Controller untuk GET /api/admin/overview?period=today|7d|30d|month
 * Menyajikan ringkasan operasional lengkap (metadata-only) untuk System Admin
 * dengan tetap menjaga backward compatibility field `stats.users` & `stats.owners`.
 */
export async function getAdminOverviewController({
  runAdminTx,
  set,
  query,
}: AdminContext) {
  try {
    const periodKey = normalizeAdminOverviewPeriod(query?.period);
    const dbStart = Date.now();
    const metrics = await runAdminTx(async (tx) => {
      return await getAdminOverviewMetrics(tx, periodKey);
    });
    const dbLatencyMs = Date.now() - dbStart;

    const services = await getAdminServicesHealth({
      dbLatencyMs,
      oracleMeta: metrics.oracleMeta,
    });

    logAdminOverviewAccessed();

    return successResponse(
      {
        period: metrics.period,
        stats: metrics.stats,
        channels: metrics.channels,
        ai: metrics.ai,
        revenue: metrics.revenue,
        health: metrics.health,
        services,
        generatedAt: new Date().toISOString(),
      },
      "Admin overview"
    );
  } catch (err: any) {
    return handleAdminOperationError(set, "get_admin_overview", err);
  }
}
