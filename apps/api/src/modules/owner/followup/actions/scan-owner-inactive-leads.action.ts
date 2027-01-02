import type { Tx } from "../../../../db/client";
import { createModuleLogger } from "../../../../logs";
import { publishOwnerRealtimeEvent } from "../../../realtime";
import { evaluateLeadPotentialAi } from "../ai/evaluate-lead-potential.ai";
import { loadOwnerFollowupKbContext } from "../ai/followup-kb-context.builder";
import { generateFollowupShortCode } from "../followup-schedule.helper";
import {
  mapFollowupLeadRow,
  maskCustomerPhone,
  type ProactiveFollowupLeadRecord,
} from "../followup.types";
import { getFollowupConfigAction } from "./get-followup-config.action";
import { recordFollowupEventAction } from "./record-followup-event.action";

const scanLogger = createModuleLogger("followup-scanner");

interface InactiveCandidateRow {
  channel: "whatsapp" | "telegram";
  sender_id: string;
  last_message_at: Date | string;
  last_seq: number;
  msg_count: number;
}

export interface ScanOwnerInactiveLeadsResult {
  scannedCandidates: number;
  createdLeads: ProactiveFollowupLeadRecord[];
  skippedNotPotential: number;
}

/**
 * Memindai percakapan pribadi pelanggan aktif yang berhenti di tengah jalan untuk 1 owner Pro.
 * Otomatis melewati grup, nomor yang diblokir/nonaktif, dan pelanggan yang sudah ada antrean aktif/cooldown.
 */
export async function scanOwnerInactiveLeadsAction(
  tx: Tx,
  ownerId: string,
  options?: { maxCandidates?: number; forceIgnoreDisabled?: boolean }
): Promise<ScanOwnerInactiveLeadsResult> {
  const config = await getFollowupConfigAction(tx, ownerId);
  if (!config.enabled && !options?.forceIgnoreDisabled) {
    return { scannedCandidates: 0, createdLeads: [], skippedNotPotential: 0 };
  }

  const [ownerMeta] = await tx<any[]>`
    SELECT
      o.business_name, o.business_type, o.custom_business_type, o.business_description,
      bc.admin_bot_name, bc.admin_persona_prompt
    FROM owners o
    LEFT JOIN bot_configs bc ON bc.owner_id = o.id
    WHERE o.id = ${ownerId}::uuid
    LIMIT 1;
  `;
  if (!ownerMeta) {
    return { scannedCandidates: 0, createdLeads: [], skippedNotPotential: 0 };
  }

  const maxCandidates = Math.min(10, Math.max(1, options?.maxCandidates ?? 5));
  const minInactiveHours = config.inactivity_hours;

  const candidates = await tx<InactiveCandidateRow[]>`
    WITH latest_customer_chats AS (
      SELECT
        cm.channel,
        cm.sender_id,
        MAX(cm.created_at) AS last_message_at,
        MAX(cm.seq) AS last_seq,
        COUNT(*)::int AS msg_count
      FROM conversation_messages cm
      WHERE cm.owner_id = ${ownerId}::uuid
        AND cm.is_owner = false
        AND cm.persona = 'admin'
        AND cm.sender_id NOT LIKE '%@g.us'
        AND cm.sender_id NOT LIKE '-%'
        AND cm.created_at >= now() - interval '14 days'
      GROUP BY cm.channel, cm.sender_id
      HAVING COUNT(*) >= 2
         AND MAX(cm.created_at) <= now() - (${minInactiveHours}::int * interval '1 hour')
    )
    SELECT lcc.*
    FROM latest_customer_chats lcc
    LEFT JOIN channel_access_rules car
      ON car.owner_id = ${ownerId}::uuid
     AND car.channel = lcc.channel
     AND car.target_id = lcc.sender_id
     AND car.status IN ('blocked', 'disabled')
    WHERE car.id IS NULL
      AND NOT EXISTS (
        SELECT 1
        FROM proactive_followup_leads pfl
        WHERE pfl.owner_id = ${ownerId}::uuid
          AND pfl.channel = lcc.channel
          AND pfl.customer_sender_id = lcc.sender_id
          AND (
            pfl.status IN ('pending_approval', 'scheduled', 'sending')
            OR (pfl.last_message_seq IS NOT NULL AND pfl.last_message_seq >= lcc.last_seq)
            OR (pfl.status = 'dismissed' AND pfl.updated_at >= now() - interval '30 days')
            OR (pfl.status = 'converted' AND pfl.updated_at >= now() - interval '30 days')
          )
      )
    ORDER BY lcc.last_message_at DESC
    LIMIT ${maxCandidates};
  `;

  const createdLeads: ProactiveFollowupLeadRecord[] = [];
  let skippedNotPotential = 0;

  for (const cand of candidates) {
    try {
      const history = await tx<any[]>`
        SELECT role, content, created_at
        FROM conversation_messages
        WHERE owner_id = ${ownerId}::uuid
          AND channel = ${cand.channel}
          AND sender_id = ${cand.sender_id}
          AND persona = 'admin'
        ORDER BY seq DESC
        LIMIT 12;
      `;

      const ordered = history.reverse().map((m) => ({
        role: (m.role === "assistant" ? "assistant" : "user") as "user" | "assistant",
        content: String(m.content || ""),
        createdAt: new Date(m.created_at).toISOString(),
      }));

      const [contactRule] = await tx<{
        target_name: string | null;
        custom_label: string | null;
        sub_persona_id: string | null;
        override_followup: boolean | null;
        kb_inheritance_mode: "inherit_plus_custom" | "custom_only" | null;
        bot_name_override: string | null;
        compiled_persona_prompt: string | null;
      }[]>`
        SELECT car.target_name, car.custom_label, car.sub_persona_id,
               sp.override_followup, sp.kb_inheritance_mode,
               sp.bot_name_override, sp.compiled_persona_prompt
        FROM channel_access_rules car
        LEFT JOIN sub_personas sp
          ON sp.id = car.sub_persona_id
         AND sp.owner_id = car.owner_id
         AND sp.is_active = true
        WHERE car.owner_id = ${ownerId}::uuid
          AND car.channel = ${cand.channel}
          AND car.target_id = ${cand.sender_id}
        LIMIT 1;
      `;

      if (contactRule?.override_followup === false) {
        skippedNotPotential++;
        continue;
      }

      const customerName = contactRule?.custom_label || contactRule?.target_name || null;
      const inactivityHours =
        (Date.now() - new Date(cand.last_message_at).getTime()) / (60 * 60 * 1000);

      const transcriptForKb = ordered.map((m) => m.content).join(" ");
      const kbSummaryText = config.use_kb_context
        ? await loadOwnerFollowupKbContext(tx, ownerId, transcriptForKb, {
            subPersonaId: contactRule?.sub_persona_id ?? null,
            kbInheritanceMode: contactRule?.kb_inheritance_mode || "inherit_plus_custom",
          })
        : null;

      const effectiveAdminPrompt =
        contactRule?.kb_inheritance_mode === "custom_only"
          ? contactRule.compiled_persona_prompt || null
          : [ownerMeta.admin_persona_prompt, contactRule?.compiled_persona_prompt]
              .filter(Boolean)
              .join("\n\n") || null;

      const evaluation = await evaluateLeadPotentialAi({
        ownerId,
        businessName: String(ownerMeta.business_name || "Bisnis Anda"),
        businessType: String(ownerMeta.business_type || "lainnya"),
        customBusinessType: ownerMeta.custom_business_type
          ? String(ownerMeta.custom_business_type)
          : null,
        businessDescription: ownerMeta.business_description
          ? String(ownerMeta.business_description)
          : null,
        kbSummaryText,
        customLeadCriteria: config.custom_lead_criteria,
        adminBotName: String(contactRule?.bot_name_override || ownerMeta.admin_bot_name || "Admin Toko"),
        adminPersonaPrompt: effectiveAdminPrompt,
        customerName,
        inactivityHours,
        messages: ordered,
      });

      if (
        !evaluation ||
        !evaluation.isPotential ||
        evaluation.potentialScore < config.min_potential_score ||
        !evaluation.summary ||
        !evaluation.draftMessage
      ) {
        skippedNotPotential++;
        continue;
      }

      const shortCode = generateFollowupShortCode();
      const maskedPhone = maskCustomerPhone(cand.channel, cand.sender_id);

      const [inserted] = await tx<any[]>`
        INSERT INTO proactive_followup_leads (
          owner_id, short_code, channel, customer_sender_id, customer_name,
          customer_phone_masked, last_customer_message_at, last_message_seq,
          potential_score, potential_level, ai_summary, ai_reason,
          suggested_interval, draft_message, status
        )
        VALUES (
          ${ownerId}::uuid, ${shortCode}, ${cand.channel}, ${cand.sender_id},
          ${customerName}, ${maskedPhone},
          ${new Date(cand.last_message_at).toISOString()}::timestamptz,
          ${cand.last_seq}::bigint,
          ${evaluation.potentialScore}, ${evaluation.potentialLevel},
          ${evaluation.summary}, ${evaluation.reason},
          ${evaluation.suggestedInterval}, ${evaluation.draftMessage},
          'pending_approval'
        )
        RETURNING *;
      `;

      await recordFollowupEventAction(tx, {
        ownerId,
        leadId: String(inserted.id),
        eventType: "detected",
        actorSource: "ai_scanner",
        detail: {
          score: evaluation.potentialScore,
          suggestedInterval: evaluation.suggestedInterval,
        },
      });

      createdLeads.push(mapFollowupLeadRow(inserted));
    } catch (err: any) {
      scanLogger.warn(`Gagal evaluasi kandidat follow-up (${cand.sender_id}): ${err.message}`);
    }
  }

  if (createdLeads.length > 0) {
    publishOwnerRealtimeEvent(ownerId, ["followup", "beranda"], "followup_leads_detected", {
      immediate: true,
    });
  }

  return {
    scannedCandidates: candidates.length,
    createdLeads,
    skippedNotPotential,
  };
}
