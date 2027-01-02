import { t } from "elysia";

/**
 * Skema validasi body untuk PUT /api/owner/personalisasi
 */
export const updatePersonalisasiBodySchema = t.Object({
  admin_bot_name: t.Optional(t.String()),
  assistant_bot_name: t.Optional(t.String()),
  admin_persona_prompt: t.Optional(t.String()),
  assistant_persona_prompt: t.Optional(t.String()),
  speaking_styles: t.Optional(t.Array(t.String())),
  custom_rules: t.Optional(t.Array(t.String())),
  assistant_speaking_styles: t.Optional(t.Array(t.String())),
  assistant_custom_rules: t.Optional(t.Array(t.String())),
  admin_language: t.Optional(t.String()),
  assistant_language: t.Optional(t.String()),
  selected_model_id: t.Optional(t.String()),
  assistant_model_id: t.Optional(t.String()),
  admin_model_id: t.Optional(t.String()),
  customer_access_mode: t.Optional(t.Union([t.Literal("open"), t.Literal("whitelist")])),
  allowed_contacts: t.Optional(t.Any()),
  allowed_groups: t.Optional(t.Any()),
  auto_reply_enabled: t.Optional(t.Boolean()),
  multi_bubble_reply_enabled: t.Optional(t.Boolean()),
  business_hours: t.Optional(t.Any()),
  banned_words: t.Optional(t.Array(t.String())),
  group_moderation_enabled: t.Optional(t.Boolean()),
  group_moderation_mode: t.Optional(t.Union([t.Literal("smart_ai"), t.Literal("strict")])),
  group_moderation_instructions: t.Optional(t.Union([t.String({ maxLength: 1000 }), t.Null()])),
});

/**
 * Skema validasi body untuk PUT /api/owner/jam-operasional
 */
export const updateJamOperasionalBodySchema = t.Object({
  business_hours: t.Object({
    is24Hours: t.Optional(t.Boolean()),
    weekly: t.Array(
      t.Object({
        id: t.String(),
        dayName: t.String(),
        isOpen: t.Boolean(),
        openTime: t.String(),
        closeTime: t.String(),
      })
    ),
    exceptions: t.Array(
      t.Object({
        id: t.String(),
        date: t.String(),
        dateLabel: t.Optional(t.String()),
        reason: t.String(),
        isClosedAllDay: t.Boolean(),
        openTime: t.Optional(t.Nullable(t.String())),
        closeTime: t.Optional(t.Nullable(t.String())),
      })
    ),
    outOfHours: t.Object({
      isEnabled: t.Boolean(),
      message: t.String(),
    }),
  }),
  auto_reply_enabled: t.Optional(t.Boolean()),
});

/**
 * Skema validasi body untuk POST /api/owner/onboarding
 */
export const submitOnboardingBodySchema = t.Object({
  userName: t.Optional(t.String()),
  businessName: t.String(),
  businessType: t.Union([
    t.Literal("kuliner"),
    t.Literal("toko"),
    t.Literal("jasa"),
    t.Literal("lainnya"),
  ]),
  customCategory: t.Optional(t.String()),
  businessDescription: t.Optional(t.String()),
  ownerPhone: t.Optional(t.String()),
  phoneVerified: t.Optional(t.Boolean()),
  timezone: t.Optional(t.String()),
  connectedBots: t.Optional(
    t.Array(
      t.Object({
        channel: t.Union([t.Literal("whatsapp"), t.Literal("telegram")]),
        externalAccountId: t.String(),
        sessionRef: t.Optional(t.String()),
      })
    )
  ),
  personalization: t.Optional(
    t.Object({
      botName: t.Optional(t.String()),
      assistantBotName: t.Optional(t.String()),
      speakingStyles: t.Optional(t.Array(t.String())),
      customRules: t.Optional(t.Array(t.String())),
      assistantSpeakingStyles: t.Optional(t.Array(t.String())),
      assistantCustomRules: t.Optional(t.Array(t.String())),
      storeLanguage: t.Optional(t.String()),
      assistantLanguage: t.Optional(t.String()),
      adminPersonaPrompt: t.Optional(t.String()),
      assistantPersonaPrompt: t.Optional(t.String()),
    })
  ),
  knowledgeBase: t.Optional(
    t.Array(
      t.Object({
        category: t.String(),
        title: t.String(),
        content: t.String(),
        is_internal: t.Optional(t.Boolean()),
      })
    )
  ),
});

/**
 * Skema validasi body untuk PUT /api/owner/kanal/groups/:id/welcome
 */
export const updateGroupWelcomeBodySchema = t.Object({
  welcome_enabled: t.Boolean(),
  welcome_template: t.Optional(t.Nullable(t.String({ maxLength: 1500 }))),
  welcome_mention_member: t.Optional(t.Boolean()),
  welcome_delay_seconds: t.Optional(t.Number({ minimum: 0, maximum: 30 })),
  welcome_ai_enhance: t.Optional(t.Boolean()),
});

export const createKbBodySchema = t.Object({
  category: t.String(),
  title: t.String(),
  content: t.String(),
  is_internal: t.Optional(t.Boolean()),
  send_as_separate_bubble: t.Optional(t.Boolean()),
  visibility_scope: t.Optional(t.Union([t.Literal("root"), t.Literal("sub_persona_only")])),
  sub_persona_ids: t.Optional(t.Array(t.String())),
});

export const updateKbBodySchema = t.Object({
  category: t.Optional(t.String()),
  title: t.Optional(t.String()),
  content: t.Optional(t.String()),
  is_internal: t.Optional(t.Boolean()),
  send_as_separate_bubble: t.Optional(t.Boolean()),
  visibility_scope: t.Optional(t.Union([t.Literal("root"), t.Literal("sub_persona_only")])),
  sub_persona_ids: t.Optional(t.Array(t.String())),
});

export const upsertAccessRuleBodySchema = t.Object({
  channel: t.Union([t.Literal("whatsapp"), t.Literal("telegram")]),
  target_type: t.Union([t.Literal("number"), t.Literal("group")]),
  target_id: t.String(),
  target_name: t.Optional(t.String()),
  custom_label: t.Optional(t.String()),
  status: t.Optional(t.Union([t.Literal("active"), t.Literal("disabled"), t.Literal("blocked")])),
  persona_mode: t.Optional(t.Union([t.Literal("assistant"), t.Literal("admin")])),
  sub_persona_id: t.Optional(t.Union([t.String(), t.Null()])),
  trigger_mode: t.Optional(t.Union([t.Literal("mention_or_reply"), t.Literal("always")])),
});
