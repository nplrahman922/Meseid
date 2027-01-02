export type ParentPersona = 'assistant' | 'admin';
export type KbInheritanceMode = 'inherit_plus_custom' | 'custom_only';
export type SubPersonaScopeMode = 'inherit' | 'business_only' | 'flexible_general';

export interface SubPersonaItem {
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
	kb_ids: string[];
	sheet_source_ids: string[];
	target_count: number;
	created_at: string;
	updated_at: string;
}

export interface FactorTreeTargetLeaf {
	id: string;
	channel: 'whatsapp' | 'telegram';
	target_type: 'number' | 'group';
	target_id: string;
	target_name: string;
	custom_label: string | null;
	status: 'active' | 'disabled' | 'blocked';
	persona_mode: ParentPersona;
	sub_persona_id: string | null;
	is_owner: boolean;
}

export interface FactorTreeSubPersonaNode extends SubPersonaItem {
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

export interface PersonaFactorTreeData {
	business_name: string;
	business_type: string;
	tier: 'free' | 'pro';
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

export interface CreateSubPersonaPayload {
	parent_persona: ParentPersona;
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
}

export type UpdateSubPersonaPayload = Omit<Partial<CreateSubPersonaPayload>, 'parent_persona'>;
