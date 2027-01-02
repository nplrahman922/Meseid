<script lang="ts">
	import SubPersonaDrawerKbTab, {
		type KbOptionItem,
		type SheetOptionItem
	} from './SubPersonaDrawerKbTab.svelte';
	import SubPersonaDrawerTargetsTab from './SubPersonaDrawerTargetsTab.svelte';
	import type {
		FactorTreeSubPersonaNode,
		FactorTreeTargetLeaf,
		KbInheritanceMode,
		SubPersonaScopeMode,
		UpdateSubPersonaPayload
	} from './sub-persona.types';

	interface Props {
		node: FactorTreeSubPersonaNode | null;
		activeTab: 'profil' | 'kb' | 'targets' | 'flags';
		kbOptions: KbOptionItem[];
		sheetOptions: SheetOptionItem[];
		allTargets: FactorTreeTargetLeaf[];
		isSaving?: boolean;
		onTabChange: (tab: 'profil' | 'kb' | 'targets' | 'flags') => void;
		onUpdate: (id: string, payload: UpdateSubPersonaPayload) => Promise<void> | void;
		onSyncKb: (id: string, kbIds: string[], sheetIds: string[]) => Promise<void> | void;
		onSaveTargets: (id: string, ruleIds: string[]) => Promise<void> | void;
		onDelete: (id: string) => Promise<void> | void;
		onSimulate: (node: FactorTreeSubPersonaNode) => void;
		onClose: () => void;
	}

	let {
		node,
		activeTab = 'profil',
		kbOptions = [],
		sheetOptions = [],
		allTargets = [],
		isSaving = false,
		onTabChange,
		onUpdate,
		onSyncKb,
		onSaveTargets,
		onDelete,
		onSimulate,
		onClose
	}: Props = $props();

	let name = $state('');
	let description = $state('');
	let botNameOverride = $state('');
	let languageOverride = $state('');
	let stylesText = $state('');
	let rulesText = $state('');
	let kbMode = $state<KbInheritanceMode>('inherit_plus_custom');
	let scopeMode = $state<SubPersonaScopeMode>('inherit');
	let overrideOperatingHours = $state<boolean | null>(null);
	let overrideMultiBubble = $state<boolean | null>(null);
	let overrideFinanceMcp = $state<boolean | null>(false);
	let overrideBooking = $state<boolean | null>(null);
	let overrideFollowup = $state<boolean | null>(null);
	let overrideModeration = $state<boolean | null>(null);
	let isActive = $state(true);

	$effect(() => {
		if (!node) return;
		name = node.name;
		description = node.description || '';
		botNameOverride = node.bot_name_override || '';
		languageOverride = node.language_override || '';
		stylesText = (node.speaking_styles || []).join(', ');
		rulesText = (node.custom_rules || []).join('\n');
		kbMode = node.kb_inheritance_mode;
		scopeMode = node.scope_mode;
		overrideOperatingHours = node.override_operating_hours;
		overrideMultiBubble = node.override_multi_bubble;
		overrideFinanceMcp = node.override_finance_mcp;
		overrideBooking = node.override_booking;
		overrideFollowup = node.override_followup;
		overrideModeration = node.override_moderation;
		isActive = node.is_active;
	});

	function parseTriState(val: string): boolean | null {
		if (val === 'true') return true;
		if (val === 'false') return false;
		return null;
	}

	function triVal(v: boolean | null): string {
		if (v === true) return 'true';
		if (v === false) return 'false';
		return 'inherit';
	}

	async function saveProfileOrFlags() {
		if (!node || !name.trim()) return;
		await onUpdate(node.id, {
			name: name.trim(),
			description: description.trim() || null,
			bot_name_override: botNameOverride.trim() || null,
			language_override: languageOverride.trim() || null,
			speaking_styles: stylesText.split(',').map((s) => s.trim()).filter(Boolean),
			custom_rules: rulesText.split('\n').map((r) => r.trim()).filter(Boolean),
			kb_inheritance_mode: kbMode,
			scope_mode: scopeMode,
			override_operating_hours: overrideOperatingHours,
			override_multi_bubble: overrideMultiBubble,
			override_finance_mcp: node.parent_persona === 'assistant' ? overrideFinanceMcp : false,
			override_booking: overrideBooking,
			override_followup: overrideFollowup,
			override_moderation: overrideModeration,
			is_active: isActive
		});
	}

	async function handleModeSwitch(mode: KbInheritanceMode) {
		kbMode = mode;
		if (node) {
			await onUpdate(node.id, { kb_inheritance_mode: mode });
		}
	}
</script>

{#if node}
	<aside class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-4 sm:p-5 space-y-4 font-inter">
		<div class="flex items-start justify-between gap-2 pb-3 border-b border-[#E5E5DF]">
			<div class="min-w-0">
				<div class="text-[11px] font-semibold text-[#1D5E37]">
					{node.parent_persona === 'assistant' ? 'Induk: Owner (Asisten)' : 'Induk: Admin Toko'}
				</div>
				<h3 class="text-sm font-semibold text-[#1F2421] truncate mt-0.5">{node.name}</h3>
			</div>
			<div class="flex items-center gap-1.5 shrink-0">
				<button
					type="button"
					onclick={() => onSimulate(node)}
					title="Uji cabang ini di Simulasi Persona"
					class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EEF5F0] border border-[#D1E0D3] text-[11px] font-medium text-[#1D5E37] hover:bg-[#EAEFE9] cursor-pointer"
				>
					<svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<polygon points="5 3 19 12 5 21 5 3" />
					</svg>
					<span>Uji</span>
				</button>
				<button
					type="button"
					onclick={onClose}
					aria-label="Tutup panel editor"
					title="Tutup panel"
					class="p-1.5 rounded-lg bg-white border border-[#E5E5DF] text-[#6B726D] hover:text-[#1F2421] cursor-pointer"
				>
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<line x1="18" y1="6" x2="6" y2="18" />
						<line x1="6" y1="6" x2="18" y2="18" />
					</svg>
				</button>
			</div>
		</div>

		<!-- 4-Tab Switcher -->
		<div class="grid grid-cols-4 gap-1 p-1 rounded-xl bg-white border border-[#E5E5DF] text-[11px]">
			{#each [
				{ id: 'profil', label: 'Profil' },
				{ id: 'kb', label: 'KB' },
				{ id: 'targets', label: 'Anggota' },
				{ id: 'flags', label: 'Saklar' }
			] as t}
				<button
					type="button"
					onclick={() => onTabChange(t.id as any)}
					class="py-1.5 rounded-lg font-medium transition-colors cursor-pointer {activeTab === t.id ? 'bg-[#1D5E37] text-white' : 'text-[#6B726D] hover:text-[#1F2421]'}"
				>
					{t.label}
				</button>
			{/each}
		</div>

		{#if activeTab === 'profil'}
			<div class="space-y-3 text-xs">
				<label class="block space-y-1">
					<span class="font-medium text-[#1F2421]">Nama Cabang Sub-Persona</span>
					<input type="text" bind:value={name} class="w-full px-3 py-2 bg-white border border-[#E5E5DF] rounded-xl text-xs" />
				</label>
				<label class="block space-y-1">
					<span class="font-medium text-[#1F2421]">Nama Bot Override (Opsional)</span>
					<input type="text" bind:value={botNameOverride} placeholder="Kosong = warisi nama bot induk" class="w-full px-3 py-2 bg-white border border-[#E5E5DF] rounded-xl text-xs" />
				</label>
				<label class="block space-y-1">
					<span class="font-medium text-[#1F2421]">Bahasa Override (Opsional)</span>
					<input type="text" bind:value={languageOverride} placeholder="Kosong = ikuti induk (auto)" class="w-full px-3 py-2 bg-white border border-[#E5E5DF] rounded-xl text-xs" />
				</label>
				<label class="block space-y-1">
					<span class="font-medium text-[#1F2421]">Gaya Bicara (pisahkan koma)</span>
					<input type="text" bind:value={stylesText} placeholder="Santai, Singkat, Responsif" class="w-full px-3 py-2 bg-white border border-[#E5E5DF] rounded-xl text-xs" />
				</label>
				<label class="block space-y-1">
					<span class="font-medium text-[#1F2421]">Aturan Khusus Cabang (1 baris = 1 aturan)</span>
					<textarea rows="3" bind:value={rulesText} placeholder="Tulis aturan khusus cabang ini..." class="w-full px-3 py-2 bg-white border border-[#E5E5DF] rounded-xl text-xs"></textarea>
				</label>
				<button
					type="button"
					disabled={isSaving}
					onclick={saveProfileOrFlags}
					class="w-full py-2 px-3 rounded-xl bg-[#1D5E37] hover:bg-[#164A2B] disabled:opacity-50 text-white font-medium cursor-pointer inline-flex items-center justify-center gap-1.5"
				>
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<polyline points="20 6 9 17 4 12" />
					</svg>
					<span>{isSaving ? 'Menyimpan...' : 'Simpan Profil Cabang'}</span>
				</button>
			</div>
		{:else if activeTab === 'kb'}
			<SubPersonaDrawerKbTab
				{node}
				{kbOptions}
				{sheetOptions}
				{isSaving}
				onChangeMode={handleModeSwitch}
				onSaveLinks={(kIds, sIds) => onSyncKb(node.id, kIds, sIds)}
			/>
		{:else if activeTab === 'targets'}
			<SubPersonaDrawerTargetsTab
				{node}
				{allTargets}
				{isSaving}
				onSaveTargets={(ids) => onSaveTargets(node.id, ids)}
			/>
		{:else}
			<div class="space-y-2.5 text-xs">
				<label class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-[#E5E5DF]">
					<span class="font-medium text-[#1F2421]">Status Cabang</span>
					<input type="checkbox" bind:checked={isActive} class="h-4 w-4 rounded text-[#1D5E37]" />
				</label>

				{#if node.parent_persona === 'assistant'}
					<label class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200">
						<div>
							<div class="font-medium text-[#1F2421]">Akses Keuangan / MCP</div>
							<div class="text-[10px] text-amber-800">Default OFF agar anggota grup non-admin tidak bisa ubah kas.</div>
						</div>
						<select
							value={overrideFinanceMcp === true ? 'true' : 'false'}
							onchange={(e) => (overrideFinanceMcp = (e.currentTarget as HTMLSelectElement).value === 'true')}
							class="px-2 py-1 bg-white border border-[#D1D5DB] rounded-lg text-[11px]"
						>
							<option value="false">Nonaktif</option>
							<option value="true">Aktif (Owner)</option>
						</select>
					</label>
				{/if}

				{#each [
					{ label: 'Jam Operasional Toko', val: triVal(overrideOperatingHours), set: (v: boolean | null) => (overrideOperatingHours = v) },
					{ label: 'Balasan Multi-Bubble', val: triVal(overrideMultiBubble), set: (v: boolean | null) => (overrideMultiBubble = v) },
					{ label: 'Booking Jadwal Tamu', val: triVal(overrideBooking), set: (v: boolean | null) => (overrideBooking = v) },
					{ label: 'AI Proactive Follow-Up', val: triVal(overrideFollowup), set: (v: boolean | null) => (overrideFollowup = v) },
					{ label: 'Moderasi Konten Otomatis', val: triVal(overrideModeration), set: (v: boolean | null) => (overrideModeration = v) }
				] as row}
					<label class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-[#E5E5DF]">
						<span class="font-medium text-[#1F2421]">{row.label}</span>
						<select
							value={row.val}
							onchange={(e) => row.set(parseTriState((e.currentTarget as HTMLSelectElement).value))}
							class="px-2 py-1 bg-white border border-[#D1D5DB] rounded-lg text-[11px]"
						>
							<option value="inherit">Ikuti Induk</option>
							<option value="true">Aktif</option>
							<option value="false">Nonaktif</option>
						</select>
					</label>
				{/each}

				<label class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-[#E5E5DF]">
					<span class="font-medium text-[#1F2421]">Cakupan Topik Chat</span>
					<select bind:value={scopeMode} class="px-2 py-1 bg-white border border-[#D1D5DB] rounded-lg text-[11px]">
						<option value="inherit">Ikuti Induk</option>
						<option value="business_only">Fokus Bisnis</option>
						<option value="flexible_general">Santai / Umum</option>
					</select>
				</label>

				<button
					type="button"
					disabled={isSaving}
					onclick={saveProfileOrFlags}
					class="w-full py-2 px-3 rounded-xl bg-[#1D5E37] hover:bg-[#164A2B] disabled:opacity-50 text-white font-medium cursor-pointer"
				>
					{isSaving ? 'Menyimpan...' : 'Simpan Saklar Fitur'}
				</button>
			</div>
		{/if}

		<div class="pt-3 border-t border-[#E5E5DF]">
			<button
				type="button"
				disabled={isSaving}
				onclick={() => onDelete(node.id)}
				class="w-full py-2 px-3 rounded-xl bg-white border border-red-200 text-red-700 hover:bg-red-50 text-xs font-medium cursor-pointer inline-flex items-center justify-center gap-1.5"
			>
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<polyline points="3 6 5 6 21 6" />
					<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
				</svg>
				<span>Hapus Sub-Persona (Kontak kembali ke Induk)</span>
			</button>
		</div>
	</aside>
{/if}
