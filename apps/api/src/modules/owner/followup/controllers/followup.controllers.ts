import { withOwnerContext } from "../../../../db/client";
import { ensureFollowupProOwner } from "./followup-pro-guard.helper";
import { getFollowupConfigAction } from "../actions/get-followup-config.action";
import { updateFollowupConfigAction } from "../actions/update-followup-config.action";
import { listFollowupLeadsAction } from "../actions/list-followup-leads.action";
import { getFollowupStatsAction } from "../actions/get-followup-stats.action";
import { approveFollowupLeadAction } from "../actions/approve-followup-lead.action";
import { dismissFollowupLeadAction } from "../actions/dismiss-followup-lead.action";
import { markFollowupConvertedAction } from "../actions/mark-followup-converted.action";
import { scanOwnerInactiveLeadsAction } from "../actions/scan-owner-inactive-leads.action";
import { runNotifyOwnerPendingLeadsJob } from "../workers/notify-owner-pending-leads.job";
import type { FollowupInterval, FollowupLeadStatus } from "../followup.types";

export async function getFollowupOverviewController({ owner, query, set }: any) {
  const gate = await ensureFollowupProOwner(owner, set);
  if (!gate.allowed) return gate.response;

  const status = (query?.status as FollowupLeadStatus | "all") || "all";
  const search = typeof query?.search === "string" ? query.search : undefined;

  const data = await withOwnerContext(owner.id, owner.userId, async (tx) => {
    const [config, stats, leads] = await Promise.all([
      getFollowupConfigAction(tx, owner.id),
      getFollowupStatsAction(tx, owner.id),
      listFollowupLeadsAction(tx, owner.id, { status, search, limit: 60 }),
    ]);
    return { config, stats, leads };
  });

  return { status: "ok", ...data };
}

export async function updateFollowupConfigController({ owner, body, set }: any) {
  const gate = await ensureFollowupProOwner(owner, set);
  if (!gate.allowed) return gate.response;

  const config = await withOwnerContext(owner.id, owner.userId, (tx) =>
    updateFollowupConfigAction(tx, owner.id, body || {})
  );
  return { status: "ok", config };
}

export async function scanFollowupLeadsController({ owner, set }: any) {
  const gate = await ensureFollowupProOwner(owner, set);
  if (!gate.allowed) return gate.response;

  const result = await withOwnerContext(owner.id, owner.userId, (tx) =>
    scanOwnerInactiveLeadsAction(tx, owner.id, {
      maxCandidates: 5,
      forceIgnoreDisabled: true,
    })
  );

  if (result.createdLeads.length > 0) {
    void runNotifyOwnerPendingLeadsJob().catch(() => {});
  }

  return {
    status: "ok",
    scannedCandidates: result.scannedCandidates,
    createdCount: result.createdLeads.length,
    skippedNotPotential: result.skippedNotPotential,
    leads: result.createdLeads,
  };
}

export async function approveFollowupLeadController({ owner, params, body, set }: any) {
  const gate = await ensureFollowupProOwner(owner, set);
  if (!gate.allowed) return gate.response;

  try {
    const lead = await withOwnerContext(owner.id, owner.userId, (tx) =>
      approveFollowupLeadAction(tx, owner.id, {
        leadId: String(params.id),
        interval: body.interval as FollowupInterval,
        draftMessage: body.draftMessage ?? null,
        decisionSource: "dashboard",
      })
    );
    return { status: "ok", lead };
  } catch (err: any) {
    set.status = 400;
    return { status: "error", message: err?.message || "Gagal menyetujui prospek follow-up." };
  }
}

export async function dismissFollowupLeadController({ owner, params, body, set }: any) {
  const gate = await ensureFollowupProOwner(owner, set);
  if (!gate.allowed) return gate.response;

  try {
    const lead = await withOwnerContext(owner.id, owner.userId, (tx) =>
      dismissFollowupLeadAction(tx, owner.id, String(params.id), "dashboard", body?.reason)
    );
    return { status: "ok", lead };
  } catch (err: any) {
    set.status = 400;
    return { status: "error", message: err?.message || "Gagal mengabaikan prospek." };
  }
}

export async function convertFollowupLeadController({ owner, params, set }: any) {
  const gate = await ensureFollowupProOwner(owner, set);
  if (!gate.allowed) return gate.response;

  try {
    const lead = await withOwnerContext(owner.id, owner.userId, (tx) =>
      markFollowupConvertedAction(tx, owner.id, String(params.id), "dashboard")
    );
    return { status: "ok", lead };
  } catch (err: any) {
    set.status = 400;
    return { status: "error", message: err?.message || "Gagal menandai prospek sebagai Deal." };
  }
}
