export type ParentPersona = "assistant" | "admin";
export type KbInheritanceMode = "inherit_plus_custom" | "custom_only";
export type SubPersonaScopeMode = "inherit" | "business_only" | "flexible_general";

export const FREE_MAX_SUB_PERSONAS_PER_ROOT = 2;
export const PRO_MAX_SUB_PERSONAS_PER_ROOT = 50;

export interface SubPersonaRecord {
  id: string;
  owner_id: string;
  parent_persona: ParentPersona;
  parent_sub_persona_id: string | null;
  name: string;
  description: string | null;
  bot_name_override: string | null;
  speaking_styles: string[];
  custom_rules: string[];
  compiled_persona_prompt: string | null;
  language_override: string | null;
  kb_inheritance_mode: KbInheritanceMode;
  override_multi_bubble: boolean | null;
  override_operating_hours: boolean | null;
  override_finance_mcp: boolean | null;
  override_booking: boolean | null;
  override_followup: boolean | null;
  override_moderation: boolean | null;
  scope_mode: SubPersonaScopeMode;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface SubPersonaSummaryDto extends SubPersonaRecord {
  kb_ids: string[];
  sheet_source_ids: string[];
  target_count: number;
}

export interface FactorTreeTargetLeaf {
  id: string;
  channel: "whatsapp" | "telegram";
  target_type: "number" | "group";
  target_id: string;
  target_name: string;
  custom_label: string | null;
  status: "active" | "disabled" | "blocked";
  persona_mode: ParentPersona;
  sub_persona_id: string | null;
  is_owner: boolean;
}

export interface FactorTreeSubPersonaNode extends SubPersonaSummaryDto {
  targets: FactorTreeTargetLeaf[];
}

export interface FactorTreeRootBranch {
  parent_persona: ParentPersona;
  label: string;
  bot_name: string;
  language: string;
  root_kb_count: number;
  root_sheet_count: number;
  sub_personas: FactorTreeSubPersonaNode[];
  direct_targets: FactorTreeTargetLeaf[];
}

export interface PersonaFactorTreeResponse {
  business_name: string;
  business_type: string;
  tier: "free" | "pro";
  quota: {
    per_root_limit: number;
    assistant_used: number;
    admin_used: number;
  };
  roots: {
    assistant: FactorTreeRootBranch;
    admin: FactorTreeRootBranch;
  };
}

export interface CreateSubPersonaInput {
  parent_persona: ParentPersona;
  parent_sub_persona_id?: string | null;
  name: string;
  description?: string | null;
  bot_name_override?: string | null;
  speaking_styles?: string[];
  custom_rules?: string[];
  language_override?: string | null;
  kb_inheritance_mode?: KbInheritanceMode;
  override_multi_bubble?: boolean | null;
  override_operating_hours?: boolean | null;
  override_finance_mcp?: boolean | null;
  override_booking?: boolean | null;
  override_followup?: boolean | null;
  override_moderation?: boolean | null;
  scope_mode?: SubPersonaScopeMode;
  is_active?: boolean;
  sort_order?: number;
}

export interface UpdateSubPersonaInput {
  name?: string;
  description?: string | null;
  bot_name_override?: string | null;
  speaking_styles?: string[];
  custom_rules?: string[];
  language_override?: string | null;
  kb_inheritance_mode?: KbInheritanceMode;
  override_multi_bubble?: boolean | null;
  override_operating_hours?: boolean | null;
  override_finance_mcp?: boolean | null;
  override_booking?: boolean | null;
  override_followup?: boolean | null;
  override_moderation?: boolean | null;
  scope_mode?: SubPersonaScopeMode;
  is_active?: boolean;
  sort_order?: number;
}

export function normalizeStringArray(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((v) => String(v ?? "").trim()).filter(Boolean);
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((v) => String(v ?? "").trim()).filter(Boolean);
        }
      } catch {
        return [];
      }
    }
  }
  return [];
}

export function mapSubPersonaRow(row: any): SubPersonaRecord {
  return {
    id: String(row.id),
    owner_id: String(row.owner_id),
    parent_persona: row.parent_persona === "assistant" ? "assistant" : "admin",
    parent_sub_persona_id: row.parent_sub_persona_id ? String(row.parent_sub_persona_id) : null,
    name: String(row.name || ""),
    description: row.description ?? null,
    bot_name_override: row.bot_name_override ?? null,
    speaking_styles: normalizeStringArray(row.speaking_styles),
    custom_rules: normalizeStringArray(row.custom_rules),
    compiled_persona_prompt: row.compiled_persona_prompt ?? null,
    language_override: row.language_override ?? null,
    kb_inheritance_mode:
      row.kb_inheritance_mode === "custom_only" ? "custom_only" : "inherit_plus_custom",
    override_multi_bubble:
      typeof row.override_multi_bubble === "boolean" ? row.override_multi_bubble : null,
    override_operating_hours:
      typeof row.override_operating_hours === "boolean" ? row.override_operating_hours : null,
    override_finance_mcp:
      typeof row.override_finance_mcp === "boolean" ? row.override_finance_mcp : null,
    override_booking:
      typeof row.override_booking === "boolean" ? row.override_booking : null,
    override_followup:
      typeof row.override_followup === "boolean" ? row.override_followup : null,
    override_moderation:
      typeof row.override_moderation === "boolean" ? row.override_moderation : null,
    scope_mode:
      row.scope_mode === "business_only" || row.scope_mode === "flexible_general"
        ? row.scope_mode
        : "inherit",
    is_active: row.is_active !== false,
    sort_order: Number(row.sort_order ?? 0),
    created_at: new Date(row.created_at).toISOString(),
    updated_at: new Date(row.updated_at).toISOString(),
  };
}
