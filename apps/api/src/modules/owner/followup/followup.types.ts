export type FollowupInterval = "3_days" | "1_week" | "1_month" | "now";

export type FollowupLeadStatus =
  | "pending_approval"
  | "scheduled"
  | "sending"
  | "sent"
  | "cancelled_replied"
  | "dismissed"
  | "converted"
  | "failed";

export type FollowupDecisionSource =
  | "dashboard"
  | "whatsapp"
  | "telegram"
  | "studio"
  | "mcp";

export type FollowupNotifyChannel =
  | "auto"
  | "whatsapp"
  | "telegram"
  | "dashboard_only";

export interface ProactiveFollowupConfig {
  enabled: boolean;
  inactivity_hours: number;
  min_potential_score: number;
  daily_send_limit: number;
  notify_channel: FollowupNotifyChannel;
  custom_notify_recipient: string | null;
  respect_operating_hours: boolean;
  use_kb_context: boolean;
  custom_lead_criteria: string | null;
}

export interface ProactiveFollowupLeadRecord {
  id: string;
  ownerId: string;
  shortCode: string;
  channel: "whatsapp" | "telegram";
  customerSenderId: string;
  customerName: string | null;
  customerPhoneMasked: string | null;
  lastCustomerMessageAt: string;
  lastMessageSeq: number | null;
  potentialScore: number;
  potentialLevel: "high" | "medium" | "low";
  aiSummary: string;
  aiReason: string | null;
  suggestedInterval: FollowupInterval;
  draftMessage: string;
  finalMessage: string | null;
  selectedInterval: FollowupInterval | null;
  followupRound: number;
  status: FollowupLeadStatus;
  scheduledSendAt: string | null;
  sentAt: string | null;
  ownerNotifiedAt: string | null;
  ownerNotifyChannel: string | null;
  ownerDecisionSource: FollowupDecisionSource | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProactiveFollowupStats {
  pendingApproval: number;
  scheduled: number;
  sentThisMonth: number;
  sentToday: number;
  dailySendLimit: number;
  convertedCount: number;
  conversionRatePct: number;
}

export const FOLLOWUP_INTERVAL_LABELS: Record<FollowupInterval, string> = {
  now: "Kirim Sekarang",
  "3_days": "3 Hari",
  "1_week": "1 Minggu",
  "1_month": "1 Bulan",
};

export const HARD_MAX_DAILY_SEND_LIMIT = 30;

export function getDefaultProactiveFollowupConfig(): ProactiveFollowupConfig {
  return {
    enabled: false,
    inactivity_hours: 6,
    min_potential_score: 65,
    daily_send_limit: 15,
    notify_channel: "auto",
    custom_notify_recipient: null,
    respect_operating_hours: true,
    use_kb_context: true,
    custom_lead_criteria: null,
  };
}

export function normalizeProactiveFollowupConfig(
  raw: unknown
): ProactiveFollowupConfig {
  const defaults = getDefaultProactiveFollowupConfig();
  let parsed: Record<string, any> = {};
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw) || {};
    } catch {
      parsed = {};
    }
  } else if (raw && typeof raw === "object") {
    parsed = raw as Record<string, any>;
  }

  const inactivity = Number(parsed.inactivity_hours);
  const minScore = Number(parsed.min_potential_score);
  const dailyLimit = Number(parsed.daily_send_limit);
  const notifyCh = parsed.notify_channel;

  return {
    enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : defaults.enabled,
    inactivity_hours: Number.isFinite(inactivity)
      ? Math.min(72, Math.max(2, Math.round(inactivity)))
      : defaults.inactivity_hours,
    min_potential_score: Number.isFinite(minScore)
      ? Math.min(95, Math.max(40, Math.round(minScore)))
      : defaults.min_potential_score,
    daily_send_limit: Number.isFinite(dailyLimit)
      ? Math.min(HARD_MAX_DAILY_SEND_LIMIT, Math.max(1, Math.round(dailyLimit)))
      : defaults.daily_send_limit,
    notify_channel:
      notifyCh === "auto" ||
      notifyCh === "whatsapp" ||
      notifyCh === "telegram" ||
      notifyCh === "dashboard_only"
        ? notifyCh
        : defaults.notify_channel,
    custom_notify_recipient:
      typeof parsed.custom_notify_recipient === "string" && parsed.custom_notify_recipient.trim()
        ? parsed.custom_notify_recipient.trim().slice(0, 80)
        : null,
    respect_operating_hours:
      typeof parsed.respect_operating_hours === "boolean"
        ? parsed.respect_operating_hours
        : defaults.respect_operating_hours,
    use_kb_context:
      typeof parsed.use_kb_context === "boolean"
        ? parsed.use_kb_context
        : defaults.use_kb_context,
    custom_lead_criteria:
      typeof parsed.custom_lead_criteria === "string" && parsed.custom_lead_criteria.trim()
        ? parsed.custom_lead_criteria.trim().slice(0, 600)
        : null,
  };
}

export function mapFollowupLeadRow(row: any): ProactiveFollowupLeadRecord {
  return {
    id: String(row.id),
    ownerId: String(row.owner_id),
    shortCode: String(row.short_code),
    channel: row.channel === "telegram" ? "telegram" : "whatsapp",
    customerSenderId: String(row.customer_sender_id),
    customerName: row.customer_name ? String(row.customer_name) : null,
    customerPhoneMasked: row.customer_phone_masked ? String(row.customer_phone_masked) : null,
    lastCustomerMessageAt: new Date(row.last_customer_message_at).toISOString(),
    lastMessageSeq: row.last_message_seq != null ? Number(row.last_message_seq) : null,
    potentialScore: Number(row.potential_score ?? 0),
    potentialLevel:
      row.potential_level === "high" || row.potential_level === "low"
        ? row.potential_level
        : "medium",
    aiSummary: String(row.ai_summary || ""),
    aiReason: row.ai_reason ? String(row.ai_reason) : null,
    suggestedInterval:
      row.suggested_interval === "1_week" ||
      row.suggested_interval === "1_month" ||
      row.suggested_interval === "now"
        ? row.suggested_interval
        : "3_days",
    draftMessage: String(row.draft_message || ""),
    finalMessage: row.final_message ? String(row.final_message) : null,
    selectedInterval: row.selected_interval || null,
    followupRound: Number(row.followup_round ?? 1),
    status: row.status,
    scheduledSendAt: row.scheduled_send_at ? new Date(row.scheduled_send_at).toISOString() : null,
    sentAt: row.sent_at ? new Date(row.sent_at).toISOString() : null,
    ownerNotifiedAt: row.owner_notified_at ? new Date(row.owner_notified_at).toISOString() : null,
    ownerNotifyChannel: row.owner_notify_channel ? String(row.owner_notify_channel) : null,
    ownerDecisionSource: row.owner_decision_source || null,
    errorMessage: row.error_message ? String(row.error_message) : null,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export function maskCustomerPhone(channel: "whatsapp" | "telegram", senderId: string): string {
  const clean = senderId.replace(/@s\.whatsapp\.net$/i, "").replace(/@lid$/i, "").trim();
  if (channel === "telegram") {
    return clean.length > 6 ? `TG #${clean.slice(0, 3)}***${clean.slice(-2)}` : `TG #${clean}`;
  }
  const digits = clean.replace(/[^0-9]/g, "");
  if (digits.length < 8) return clean;
  return `+${digits.slice(0, 2)} ${digits.slice(2, 5)}-${digits.slice(5, 9)}-XXXX`;
}
