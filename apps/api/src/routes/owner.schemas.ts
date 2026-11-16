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
