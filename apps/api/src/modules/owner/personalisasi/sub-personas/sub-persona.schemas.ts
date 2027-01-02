import { t } from "elysia";

const parentPersonaSchema = t.Union([t.Literal("assistant"), t.Literal("admin")]);
const kbModeSchema = t.Union([t.Literal("inherit_plus_custom"), t.Literal("custom_only")]);
const scopeModeSchema = t.Union([
  t.Literal("inherit"),
  t.Literal("business_only"),
  t.Literal("flexible_general"),
]);
const nullableBool = t.Optional(t.Union([t.Boolean(), t.Null()]));
const nullableStr = (maxLength: number) =>
  t.Optional(t.Union([t.String({ maxLength }), t.Null()]));

export const createSubPersonaBodySchema = t.Object({
  parent_persona: parentPersonaSchema,
  parent_sub_persona_id: nullableStr(64),
  name: t.String({ minLength: 1, maxLength: 80 }),
  description: nullableStr(300),
  bot_name_override: nullableStr(80),
  speaking_styles: t.Optional(t.Array(t.String({ maxLength: 60 }), { maxItems: 12 })),
  custom_rules: t.Optional(t.Array(t.String({ maxLength: 500 }), { maxItems: 25 })),
  language_override: nullableStr(60),
  kb_inheritance_mode: t.Optional(kbModeSchema),
  override_multi_bubble: nullableBool,
  override_operating_hours: nullableBool,
  override_finance_mcp: nullableBool,
  override_booking: nullableBool,
  override_followup: nullableBool,
  override_moderation: nullableBool,
  scope_mode: t.Optional(scopeModeSchema),
  is_active: t.Optional(t.Boolean()),
  sort_order: t.Optional(t.Integer({ minimum: 0, maximum: 1000 })),
});

export const updateSubPersonaBodySchema = t.Object({
  name: t.Optional(t.String({ minLength: 1, maxLength: 80 })),
  description: nullableStr(300),
  bot_name_override: nullableStr(80),
  speaking_styles: t.Optional(t.Array(t.String({ maxLength: 60 }), { maxItems: 12 })),
  custom_rules: t.Optional(t.Array(t.String({ maxLength: 500 }), { maxItems: 25 })),
  language_override: nullableStr(60),
  kb_inheritance_mode: t.Optional(kbModeSchema),
  override_multi_bubble: nullableBool,
  override_operating_hours: nullableBool,
  override_finance_mcp: nullableBool,
  override_booking: nullableBool,
  override_followup: nullableBool,
  override_moderation: nullableBool,
  scope_mode: t.Optional(scopeModeSchema),
  is_active: t.Optional(t.Boolean()),
  sort_order: t.Optional(t.Integer({ minimum: 0, maximum: 1000 })),
});

export const syncSubPersonaKbBodySchema = t.Object({
  kb_ids: t.Optional(t.Array(t.String({ minLength: 1, maxLength: 64 }), { maxItems: 200 })),
  sheet_source_ids: t.Optional(t.Array(t.String({ minLength: 1, maxLength: 64 }), { maxItems: 50 })),
});

export const assignSubPersonaTargetsBodySchema = t.Object({
  access_rule_ids: t.Array(t.String({ minLength: 1, maxLength: 64 }), { maxItems: 200 }),
  mode: t.Optional(t.Union([t.Literal("assign"), t.Literal("unassign"), t.Literal("replace")])),
});
