<script lang="ts">
	import { SUB_PERSONA_TEMPLATES, type SubPersonaQuickTemplate } from './sub-persona.presets';
	import type { CreateSubPersonaPayload, KbInheritanceMode, ParentPersona } from './sub-persona.types';

	interface Props {
		isOpen: boolean;
		parentPersona: ParentPersona;
		isSaving?: boolean;
		errorMessage?: string;
		onCreate: (payload: CreateSubPersonaPayload) => Promise<void> | void;
		onClose: () => void;
	}

	let {
		isOpen = false,
		parentPersona = 'admin',
		isSaving = false,
		errorMessage = '',
		onCreate,
		onClose
	}: Props = $props();

	let name = $state('');
	let description = $state('');
	let botNameOverride = $state('');
	let stylesText = $state('');
	let rulesText = $state('');
	let kbMode = $state<KbInheritanceMode>('inherit_plus_custom');
	let overrideOperatingHours = $state<boolean | null>(null);
	let overrideFinanceMcp = $state<boolean | null>(false);
	let overrideFollowup = $state<boolean | null>(null);
	let overrideModeration = $state<boolean | null>(null);
	let scopeMode = $state<'inherit' | 'business_only' | 'flexible_general'>('inherit');

	let matchingTemplates = $derived(
		SUB_PERSONA_TEMPLATES.filter((tpl) => tpl.parent_persona === parentPersona)
	);

	$effect(() => {
		if (isOpen) {
			name = '';
			description = '';
			botNameOverride = '';
			stylesText = '';
			rulesText = '';
			kbMode = 'inherit_plus_custom';
			overrideOperatingHours = null;
			overrideFinanceMcp = false;
			overrideFollowup = null;
			overrideModeration = null;
			scopeMode = 'inherit';
		}
	});

	function applyTemplate(tpl: SubPersonaQuickTemplate) {
		name = tpl.defaults.name;
		description = tpl.defaults.description || '';
		botNameOverride = tpl.defaults.bot_name_override || '';
		stylesText = (tpl.defaults.speaking_styles || []).join(', ');
		rulesText = (tpl.defaults.custom_rules || []).join('\n');
		kbMode = tpl.defaults.kb_inheritance_mode || 'inherit_plus_custom';
		overrideOperatingHours = tpl.defaults.override_operating_hours ?? null;
		overrideFinanceMcp = tpl.defaults.override_finance_mcp ?? false;
		overrideFollowup = tpl.defaults.override_followup ?? null;
		overrideModeration = tpl.defaults.override_moderation ?? null;
		scopeMode = tpl.defaults.scope_mode || 'inherit';
	}

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		if (!name.trim()) return;
		await onCreate({
			parent_persona: parentPersona,
			name: name.trim(),
			description: description.trim() || null,
			bot_name_override: botNameOverride.trim() || null,
			speaking_styles: stylesText.split(',').map((s) => s.trim()).filter(Boolean),
			custom_rules: rulesText.split('\n').map((r) => r.trim()).filter(Boolean),
			kb_inheritance_mode: kbMode,
			override_operating_hours: overrideOperatingHours,
			override_finance_mcp: parentPersona === 'assistant' ? overrideFinanceMcp : false,
			override_followup: overrideFollowup,
			override_moderation: overrideModeration,
			scope_mode: scopeMode
		});
	}
</script>

{#if isOpen}
	<div class="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 font-inter" role="dialog" aria-modal="true">
		<div class="w-full max-w-lg bg-white rounded-2xl border border-[#E5E5DF] shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
			<div class="px-5 py-4 border-b border-[#E5E5DF] flex items-center justify-between">
				<div>
					<div class="text-[11px] font-semibold text-[#1D5E37]">
						{parentPersona === 'assistant' ? 'Di bawah Induk Owner (Asisten)' : 'Di bawah Induk Admin Toko'}
					</div>
					<h3 class="text-base font-semibold text-[#1F2421]">Tambah Sub-Persona Baru</h3>
				</div>
				<button
					type="button"
					onclick={onClose}
					aria-label="Tutup modal"
					class="p-1.5 rounded-lg text-[#6B726D] hover:bg-[#FAF9F6] cursor-pointer"
				>
					<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<line x1="18" y1="6" x2="6" y2="18" />
						<line x1="6" y1="6" x2="18" y2="18" />
					</svg>
				</button>
			</div>

			<form onsubmit={handleSubmit} class="p-5 space-y-4 overflow-y-auto text-xs">
				{#if errorMessage}
					<div class="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700">
						{errorMessage}
					</div>
				{/if}

				<div class="space-y-1.5">
					<span class="block font-medium text-[#1F2421]">Template Cepat (Opsional)</span>
					<div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
						{#each matchingTemplates as tpl (tpl.id)}
							<button
								type="button"
								onclick={() => applyTemplate(tpl)}
								class="p-2.5 rounded-xl bg-[#FAF9F6] border border-[#E5E5DF] hover:border-[#1D5E37] text-left cursor-pointer transition-colors"
							>
								<div class="font-semibold text-[#1F2421]">{tpl.label}</div>
								<div class="text-[11px] text-[#6B726D] mt-0.5">{tpl.summary}</div>
							</button>
						{/each}
					</div>
				</div>

				<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
					<label class="block space-y-1">
						<span class="font-medium text-[#1F2421]">Nama Cabang *</span>
						<input type="text" required bind:value={name} placeholder="Mis. Grup Komunitas / Reseller" class="w-full px-3 py-2 bg-white border border-[#E5E5DF] rounded-xl text-xs" />
					</label>
					<label class="block space-y-1">
						<span class="font-medium text-[#1F2421]">Nama Bot (Opsional)</span>
						<input type="text" bind:value={botNameOverride} placeholder="Kosong = ikut induk" class="w-full px-3 py-2 bg-white border border-[#E5E5DF] rounded-xl text-xs" />
					</label>
				</div>

				<div class="space-y-1.5">
					<span class="block font-medium text-[#1F2421]">Mode Knowledge Base</span>
					<div class="grid grid-cols-2 gap-2">
						<button
							type="button"
							onclick={() => (kbMode = 'inherit_plus_custom')}
							class="p-2.5 rounded-xl border text-left cursor-pointer {kbMode === 'inherit_plus_custom' ? 'border-[#1D5E37] bg-[#EEF5F0] text-[#1D5E37]' : 'border-[#E5E5DF] bg-white text-[#4B5563]'}"
						>
							<div class="font-semibold">Gabung Induk</div>
							<div class="text-[10px] opacity-80">KB Induk + KB Khusus</div>
						</button>
						<button
							type="button"
							onclick={() => (kbMode = 'custom_only')}
							class="p-2.5 rounded-xl border text-left cursor-pointer {kbMode === 'custom_only' ? 'border-amber-500 bg-amber-50 text-amber-900' : 'border-[#E5E5DF] bg-white text-[#4B5563]'}"
						>
							<div class="font-semibold">Mandiri</div>
							<div class="text-[10px] opacity-80">Hanya KB Khusus cabang</div>
						</button>
					</div>
				</div>

				<label class="block space-y-1">
					<span class="font-medium text-[#1F2421]">Gaya Bicara (pisahkan koma)</span>
					<input type="text" bind:value={stylesText} placeholder="Ramah, Singkat, Santai" class="w-full px-3 py-2 bg-white border border-[#E5E5DF] rounded-xl text-xs" />
				</label>

				<label class="block space-y-1">
					<span class="font-medium text-[#1F2421]">Aturan Khusus Cabang (1 baris = 1 aturan)</span>
					<textarea rows="3" bind:value={rulesText} placeholder="Contoh: Jawab langsung ke inti tanpa promosi toko..." class="w-full px-3 py-2 bg-white border border-[#E5E5DF] rounded-xl text-xs"></textarea>
				</label>

				<div class="flex items-center justify-end gap-2 pt-3 border-t border-[#F3F3EE]">
					<button type="button" onclick={onClose} class="px-4 py-2 rounded-xl bg-white border border-[#D1D5DB] text-[#4B5563] cursor-pointer">
						Batal
					</button>
					<button type="submit" disabled={isSaving} class="px-4 py-2 rounded-xl bg-[#1D5E37] hover:bg-[#164A2B] disabled:opacity-50 text-white font-medium cursor-pointer inline-flex items-center gap-1.5">
						<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<line x1="12" y1="5" x2="12" y2="19" />
							<line x1="5" y1="12" x2="19" y2="12" />
						</svg>
						<span>{isSaving ? 'Membuat...' : 'Buat Sub-Persona'}</span>
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
