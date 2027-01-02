import type { CreateSubPersonaPayload, ParentPersona } from './sub-persona.types';

export interface SubPersonaQuickTemplate {
	id: string;
	label: string;
	parent_persona: ParentPersona;
	summary: string;
	defaults: Omit<CreateSubPersonaPayload, 'parent_persona'>;
}

export const SUB_PERSONA_TEMPLATES: SubPersonaQuickTemplate[] = [
	{
		id: 'grup-admin',
		label: 'Grup Para Admin / Tim',
		parent_persona: 'assistant',
		summary: 'Gabung KB Induk + SOP internal, ringkas dan to the point.',
		defaults: {
			name: 'Grup Para Admin',
			description: 'Koordinasi tim operasional & admin harian',
			bot_name_override: 'Asisten Operasional',
			speaking_styles: ['Ringkas', 'Solutif', 'Sigap'],
			custom_rules: ['Langsung ke inti dan utamakan SOP operasional terbaru'],
			kb_inheritance_mode: 'inherit_plus_custom',
			override_operating_hours: false,
			override_finance_mcp: false,
			scope_mode: 'flexible_general'
		}
	},
	{
		id: 'grup-keluarga',
		label: 'Grup Keluarga',
		parent_persona: 'assistant',
		summary: 'Mode Mandiri (lepas KB bisnis), hangat, santai, bebas candaan.',
		defaults: {
			name: 'Grup Keluarga',
			description: 'Obrolan santai keluarga tanpa konteks jualan toko',
			bot_name_override: 'Asisten Keluarga',
			speaking_styles: ['Hangat', 'Ramah', 'Santai'],
			custom_rules: ['Gunakan bahasa akrab dan jangan bahas katalog atau harga toko'],
			kb_inheritance_mode: 'custom_only',
			override_operating_hours: false,
			override_finance_mcp: false,
			override_moderation: false,
			scope_mode: 'flexible_general'
		}
	},
	{
		id: 'grup-game',
		label: 'Grup Main Game',
		parent_persona: 'assistant',
		summary: 'Mode Mandiri, singkat, santai, fokus jadwal mabar.',
		defaults: {
			name: 'Grup Main Game',
			description: 'Komunitas mabar dan hiburan non-bisnis',
			bot_name_override: 'Bot Squad',
			speaking_styles: ['Singkat', 'Santai', 'Responsif'],
			custom_rules: ['Gunakan bahasa santai anak game dan jangan sebut produk bisnis'],
			kb_inheritance_mode: 'custom_only',
			override_operating_hours: false,
			override_finance_mcp: false,
			override_moderation: false,
			scope_mode: 'flexible_general'
		}
	},
	{
		id: 'grup-komunitas',
		label: 'Grup Komunitas',
		parent_persona: 'admin',
		summary: 'Gabung KB Publik + aturan grup, edukatif, moderasi aktif.',
		defaults: {
			name: 'Grup Komunitas',
			description: 'Forum diskusi publik dan komunitas pelanggan',
			bot_name_override: 'Moderator Komunitas',
			speaking_styles: ['Edukatif', 'Ramah', 'Sopan'],
			custom_rules: ['Jawab pertanyaan materi dengan suportif dan jaga etika diskusi grup'],
			kb_inheritance_mode: 'inherit_plus_custom',
			override_operating_hours: false,
			override_followup: false,
			override_moderation: true,
			scope_mode: 'flexible_general'
		}
	},
	{
		id: 'reseller-vip',
		label: 'Reseller / VIP Partner',
		parent_persona: 'admin',
		summary: 'Gabung KB Publik + pricelist khusus grosir/partner.',
		defaults: {
			name: 'Reseller / VIP',
			description: 'Pelanggan prioritas, partner, dan agen grosir',
			bot_name_override: 'Admin Partner',
			speaking_styles: ['Akrab', 'Profesional', 'Cepat'],
			custom_rules: ['Prioritaskan skema harga partner/grosir dari KB khusus cabang ini'],
			kb_inheritance_mode: 'inherit_plus_custom',
			override_multi_bubble: true,
			override_followup: true,
			scope_mode: 'business_only'
		}
	}
];
