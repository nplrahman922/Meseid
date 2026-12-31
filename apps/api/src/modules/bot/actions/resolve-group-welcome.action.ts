import type { Tx } from "../../../db/client";
import { createModuleLogger } from "../../../logs/logger";
import { syncWalletSnapshotAction } from "../../billing/actions/sync-wallet.helper";
import {
  formatOperatingHoursSummary,
  renderGroupWelcomeTemplate,
  type WelcomeMemberInfo,
} from "../../owner/kanal/helpers/welcome-template.renderer";
import { enhanceGroupWelcomeWithAi } from "../../owner/kanal/helpers/welcome-ai-enhancer.helper";

const logger = createModuleLogger("resolve-group-welcome");
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ResolveGroupWelcomeInput {
  channel: "whatsapp" | "telegram";
  session_id?: string;
  bot_id?: string;
  owner_id?: string;
  phone_number?: string;
  group_id: string;
  group_name?: string;
  new_members: WelcomeMemberInfo[];
}

export interface ResolveGroupWelcomeResult {
  should_send: boolean;
  reason?: string;
  owner_id?: string;
  message?: string;
  delay_seconds?: number;
  mention_member?: boolean;
  ai_enhanced?: boolean;
}

async function resolveActiveOwnerId(
  tx: Tx,
  input: ResolveGroupWelcomeInput
): Promise<string | null> {
  const sessionId = (input.session_id || "").trim();
  if (input.channel === "whatsapp" && (!sessionId || sessionId === "default")) {
    return null;
  }

  let candidateOwnerId =
    input.owner_id && UUID_REGEX.test(input.owner_id.trim()) ? input.owner_id.trim() : null;

  if (!candidateOwnerId && sessionId.startsWith("owner_")) {
    const derived = sessionId.replace(/^owner_/, "").replace(/_/g, "-");
    if (UUID_REGEX.test(derived)) candidateOwnerId = derived;
  }

  if (candidateOwnerId) {
    const [ownerRow] = await tx<{ id: string }[]>`
      SELECT id FROM owners WHERE id = ${candidateOwnerId}::uuid AND status = 'active' LIMIT 1;
    `;
    if (ownerRow?.id) return ownerRow.id;
  }

  if (input.channel === "telegram") {
    const botId = (input.bot_id || "").trim();
    if (!botId) return null;
    const [conn] = await tx<{ owner_id: string }[]>`
      SELECT cc.owner_id
      FROM channel_connections cc
      JOIN owners o ON o.id = cc.owner_id
      WHERE cc.channel = 'telegram'
        AND o.status = 'active'
        AND (cc.external_account_id = ${botId} OR cc.session_ref = ${botId})
      ORDER BY (cc.status = 'connected') DESC, cc.updated_at DESC
      LIMIT 1;
    `;
    return conn?.owner_id || null;
  }

  const cleanPhone = (input.phone_number || "").replace(/[^0-9]/g, "");
  const [conn] = await tx<{ owner_id: string }[]>`
    SELECT cc.owner_id
    FROM channel_connections cc
    JOIN owners o ON o.id = cc.owner_id
    WHERE cc.channel = 'whatsapp'
      AND o.status = 'active'
      AND (
        cc.session_ref = ${sessionId}
        OR (${cleanPhone !== ""} AND regexp_replace(cc.external_account_id, '[^0-9]', '', 'g') = ${cleanPhone})
      )
    ORDER BY (cc.status = 'connected') DESC, cc.updated_at DESC
    LIMIT 1;
  `;
  return conn?.owner_id || null;
}

/**
 * Menentukan apakah bot boleh mengirim sapaan member baru pada sebuah grup,
 * merender template kustom grup + optional Variasi AI Natural (Pro), dan mencatat log aktivitas.
 */
export async function resolveGroupWelcomeAction(
  tx: Tx,
  input: ResolveGroupWelcomeInput
): Promise<ResolveGroupWelcomeResult> {
  const groupId = (input.group_id || "").trim();
  if (!groupId || !Array.isArray(input.new_members) || input.new_members.length === 0) {
    return { should_send: false, reason: "invalid_payload" };
  }

  const ownerId = await resolveActiveOwnerId(tx, input);
  if (!ownerId) {
    return { should_send: false, reason: "owner_not_found" };
  }

  const explicitGroupName = (input.group_name || "").trim();

  const [rule] = await tx<{
    id: string;
    target_name: string;
    status: string;
    persona_mode: "assistant" | "admin";
    welcome_enabled: boolean;
    welcome_template: string | null;
    welcome_mention_member: boolean;
    welcome_delay_seconds: number;
    welcome_ai_enhance: boolean;
  }[]>`
    SELECT id, target_name, status, persona_mode,
           welcome_enabled, welcome_template, welcome_mention_member,
           welcome_delay_seconds, welcome_ai_enhance
    FROM channel_access_rules
    WHERE owner_id = ${ownerId}::uuid
      AND channel = ${input.channel}
      AND target_id = ${groupId}
      AND target_type = 'group'
    LIMIT 1;
  `;

  if (!rule) {
    // Auto-daftarkan grup baru secara aman (welcome_enabled = false by default)
    await tx`
      INSERT INTO channel_access_rules (
        owner_id, channel, target_type, target_id, target_name,
        status, persona_mode, trigger_mode, welcome_enabled
      )
      VALUES (
        ${ownerId}::uuid, ${input.channel}, 'group', ${groupId},
        ${explicitGroupName || groupId}, 'active', 'admin', 'mention_or_reply', false
      )
      ON CONFLICT (owner_id, channel, target_id) DO NOTHING;
    `;
    return { should_send: false, reason: "group_discovered_welcome_disabled", owner_id: ownerId };
  }

  if (explicitGroupName && explicitGroupName !== rule.target_name) {
    await tx`
      UPDATE channel_access_rules
      SET target_name = ${explicitGroupName}, updated_at = now()
      WHERE id = ${rule.id}::uuid AND owner_id = ${ownerId}::uuid;
    `;
  }

  if (rule.status !== "active") {
    return { should_send: false, reason: `group_${rule.status}`, owner_id: ownerId };
  }

  if (!rule.welcome_enabled) {
    return { should_send: false, reason: "welcome_disabled", owner_id: ownerId };
  }

  const [ownerInfo] = await tx<{ business_name: string }[]>`
    SELECT business_name FROM owners WHERE id = ${ownerId}::uuid LIMIT 1;
  `;
  const [botCfg] = await tx<{
    business_hours: any;
    admin_persona_prompt: string | null;
    assistant_persona_prompt: string | null;
  }[]>`
    SELECT business_hours, admin_persona_prompt, assistant_persona_prompt
    FROM bot_configs
    WHERE owner_id = ${ownerId}::uuid
    LIMIT 1;
  `;

  const groupName = explicitGroupName || rule.target_name || "Grup";
  const businessName = ownerInfo?.business_name || "Bisnis Kami";
  const operatingHoursSummary = formatOperatingHoursSummary(botCfg?.business_hours);

  const rendered = renderGroupWelcomeTemplate({
    channel: input.channel,
    template: rule.welcome_template,
    mentionMember: Boolean(rule.welcome_mention_member),
    groupName,
    businessName,
    operatingHoursSummary,
    members: input.new_members,
  });

  let finalMessage = rendered.message;
  let aiEnhanced = false;

  if (rule.welcome_ai_enhance) {
    const wallet = await syncWalletSnapshotAction(tx, ownerId);
    if (wallet.isPro) {
      const enhanced = await enhanceGroupWelcomeWithAi({
        ownerId,
        personaMode: rule.persona_mode || "admin",
        businessName,
        groupName,
        personaPrompt:
          rule.persona_mode === "assistant"
            ? botCfg?.assistant_persona_prompt
            : botCfg?.admin_persona_prompt,
        renderedMessage: rendered.message,
        requiredMentionTokens: rendered.mentionTokens,
      });
      finalMessage = enhanced.message;
      aiEnhanced = enhanced.aiEnhanced;
    }
  }

  await tx`
    INSERT INTO chat_logs (owner_id, channel, external_sender_id, summary, intent, sentiment)
    VALUES (
      ${ownerId}::uuid,
      ${input.channel},
      ${groupId},
      ${`Menyapa anggota baru (${rendered.memberNamesText}) di grup ${groupName}`},
      'group_welcome',
      'positive'
    );
  `;

  logger.info(
    `Sapaan grup disiapkan untuk owner ${ownerId} (${input.channel} / ${groupName}): ${input.new_members.length} member baru (aiEnhanced=${aiEnhanced}).`,
    { ownerId, channel: input.channel, groupId, aiEnhanced }
  );

  return {
    should_send: true,
    owner_id: ownerId,
    message: finalMessage,
    delay_seconds: Math.max(0, Math.min(30, Number(rule.welcome_delay_seconds ?? 3))),
    mention_member: Boolean(rule.welcome_mention_member),
    ai_enhanced: aiEnhanced,
  };
}
