import { Tx } from "../../../db/client";
import { handleAdminOperationError, successResponse, type SetContext } from "../../../logs";
import type {
  AdminTokenAnalyticsPayload,
  AdminTokenAnalyticsQuery,
} from "../admin-token-analytics.types";
import {
  getAdminTokenSummaryAction,
  normalizeTokenAnalyticsQuery,
} from "../actions/get-admin-token-summary.action";
import { listAdminModelTelemetryAction } from "../actions/list-admin-model-telemetry.action";
import { listAdminTopTokenOwnersAction } from "../actions/list-admin-top-token-owners.action";

export async function getAdminTokenAnalyticsController({
  runAdminTx,
  query,
  set,
}: {
  runAdminTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
  query?: AdminTokenAnalyticsQuery;
  set: SetContext;
}) {
  try {
    const filter = normalizeTokenAnalyticsQuery(query);

    const payload: AdminTokenAnalyticsPayload = await runAdminTx(async (tx) => {
      const summaryData = await getAdminTokenSummaryAction(tx, filter);
      const modelData = await listAdminModelTelemetryAction(tx, filter);
      const topOwners = await listAdminTopTokenOwnersAction(tx, filter, 15);

      return {
        period: {
          key: filter.periodKey,
          label: filter.periodLabel,
          fromIso: filter.fromIso,
          toIso: filter.toIso,
          fromDate: filter.fromDate,
          toDate: filter.toDate,
        },
        filters: {
          feature: filter.feature,
          billingMode: filter.billingMode,
        },
        fx: summaryData.fx,
        summary: summaryData.summary,
        reconciliation: summaryData.reconciliation,
        dailyTrend: summaryData.dailyTrend,
        models: modelData.models,
        byFeature: modelData.byFeature,
        topOwners,
        generatedAt: new Date().toISOString(),
      };
    });

    return successResponse(payload, "Analitik token & biaya AI berhasil dimuat");
  } catch (err: any) {
    return handleAdminOperationError(set, "get_admin_token_analytics", err);
  }
}
