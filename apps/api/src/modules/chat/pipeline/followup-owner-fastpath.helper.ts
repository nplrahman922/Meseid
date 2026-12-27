import { withOwnerContext } from "../../../db/client";
import type { ChannelOwnerResolution } from "./owner-resolver";
import { approveFollowupLeadAction } from "../../owner/followup/actions/approve-followup-lead.action";
import { dismissFollowupLeadAction } from "../../owner/followup/actions/dismiss-followup-lead.action";
import {
  FOLLOWUP_INTERVAL_LABELS,
  type FollowupInterval,
} from "../../owner/followup/followup.types";

export interface ParsedFollowupFastDecision {
  shortCode: string | null;
  action: "approve" | "dismiss";
  interval?: FollowupInterval;
}

const CALLBACK_RE = /^fu:(FU-[A-Z0-9]+):(3_days|1_week|1_month|now|dismiss)$/i;
const SHORT_CODE_PREFIX_RE = /^#?(FU-[A-Z0-9]+)\s+(.+)$/i;

function parseIntervalToken(raw: string): { action: "approve" | "dismiss"; interval?: FollowupInterval } | null {
  const token = raw.trim().toLowerCase().replace(/[!.,?]+$/g, "");
  if (/^(?:ya\s+)?(?:3h|3\s*hari|3d|tiga\s*hari)$/i.test(token)) {
    return { action: "approve", interval: "3_days" };
  }
  if (/^(?:ya\s+)?(?:1m|1\s*minggu|7h|7\s*hari|1w|seminggu)$/i.test(token)) {
    return { action: "approve", interval: "1_week" };
  }
  if (/^(?:ya\s+)?(?:1b|1\s*bulan|30h|30\s*hari|sebulan)$/i.test(token)) {
    return { action: "approve", interval: "1_month" };
  }
  if (/^(?:kirim|kirim\s*sekarang|send\s*now|gas\s*kirim)$/i.test(token)) {
    return { action: "approve", interval: "now" };
  }
  if (/^(?:batal|abaikan|tolak|skip|jangan|cancel)$/i.test(token)) {
    return { action: "dismiss" };
  }
  return null;
}

export function parseOwnerFollowupFastDecision(rawText: string): ParsedFollowupFastDecision | null {
  const cleaned = rawText.replace(/^@\S+\s+/i, "").replace(/\s+/g, " ").trim();
  if (!cleaned || cleaned.length > 60) return null;

  const cbMatch = cleaned.match(CALLBACK_RE);
  if (cbMatch) {
    const shortCode = cbMatch[1].toUpperCase();
    const act = cbMatch[2].toLowerCase();
    if (act === "dismiss") return { shortCode, action: "dismiss" };
    return { shortCode, action: "approve", interval: act as FollowupInterval };
  }

  const codeMatch = cleaned.match(SHORT_CODE_PREFIX_RE);
  if (codeMatch) {
    const parsed = parseIntervalToken(codeMatch[2]);
    if (!parsed) return null;
    return { shortCode: codeMatch[1].toUpperCase(), ...parsed };
  }

  const plain = parseIntervalToken(cleaned);
  if (!plain) return null;
  return { shortCode: null, ...plain };
}

/**
 * Fast-path deterministik (0 token LLM) untuk keputusan cepat Owner di WA/Telegram
 * atas notifikasi prospek follow-up (`3h`, `1m`, `1b`, `kirim`, `batal`, atau callback Telegram).
 */
export async function tryProcessOwnerFollowupFastPath(params: {
  owner: ChannelOwnerResolution;
  channel: "whatsapp" | "telegram";
  userMessage: string;
}): Promise<{ handled: boolean; replyText?: string }> {
  const parsed = parseOwnerFollowupFastDecision(params.userMessage);
  if (!parsed) return { handled: false };

  return await withOwnerContext(params.owner.owner_id, params.owner.user_id, async (tx) => {
    const [lead] = parsed.shortCode
      ? await tx<{ id: string; short_code: string; customer_name: string | null; customer_phone_masked: string | null }[]>`
          SELECT id, short_code, customer_name, customer_phone_masked
          FROM proactive_followup_leads
          WHERE owner_id = ${params.owner.owner_id}::uuid
            AND UPPER(short_code) = ${parsed.shortCode}
            AND status = 'pending_approval'
          LIMIT 1;
        `
      : await tx<{ id: string; short_code: string; customer_name: string | null; customer_phone_masked: string | null }[]>`
          SELECT id, short_code, customer_name, customer_phone_masked
          FROM proactive_followup_leads
          WHERE owner_id = ${params.owner.owner_id}::uuid
            AND status = 'pending_approval'
            AND owner_notified_at IS NOT NULL
          ORDER BY owner_notified_at DESC, created_at DESC
          LIMIT 1;
        `;

    if (!lead) return { handled: false };

    const targetLabel = lead.customer_name || lead.customer_phone_masked || "Pelanggan";
    const source = params.channel === "telegram" ? "telegram" : "whatsapp";

    if (parsed.action === "dismiss") {
      await dismissFollowupLeadAction(tx, params.owner.owner_id, String(lead.id), source);
      return {
        handled: true,
        replyText: `Siap, prospek *${targetLabel}* (#${lead.short_code}) sudah diabaikan dan tidak akan di-follow-up.`,
      };
    }

    const interval = parsed.interval || "3_days";
    const updated = await approveFollowupLeadAction(tx, params.owner.owner_id, {
      leadId: String(lead.id),
      interval,
      decisionSource: source,
    });

    const whenStr = updated.scheduledSendAt
      ? new Date(updated.scheduledSendAt).toLocaleString("id-ID", {
          timeZone: params.owner.timezone || "Asia/Jakarta",
          dateStyle: "medium",
          timeStyle: "short",
        })
      : "segera";

    return {
      handled: true,
      replyText: `Siap! Follow-up untuk *${targetLabel}* (#${lead.short_code}) disetujui dengan jadwal *${FOLLOWUP_INTERVAL_LABELS[interval]}* (rencana kirim: ${whenStr}). Jika pelanggan membalas duluan, antrean otomatis dibatalkan.`,
    };
  });
}
