<script lang="ts">
	import type { FactorTreeSubPersonaNode, FactorTreeTargetLeaf } from './sub-persona.types';

	interface Props {
		node: FactorTreeSubPersonaNode;
		allTargets: FactorTreeTargetLeaf[];
		isSaving?: boolean;
		onSaveTargets: (selectedRuleIds: string[]) => Promise<void> | void;
	}

	let { node, allTargets = [], isSaving = false, onSaveTargets }: Props = $props();

	let selectedIds = $state<string[]>([]);
	let search = $state('');

	$effect(() => {
		selectedIds = node.targets.map((t) => t.id);
	});

	let filteredTargets = $derived(
		allTargets.filter((t) => {
			if (!search.trim()) return true;
			const q = search.trim().toLowerCase();
			return (
				t.target_name.toLowerCase().includes(q) ||
				t.target_id.toLowerCase().includes(q) ||
				(t.custom_label || '').toLowerCase().includes(q)
			);
		})
	);

	function toggleTarget(id: string) {
		selectedIds = selectedIds.includes(id)
			? selectedIds.filter((x) => x !== id)
			: [...selectedIds, id];
	}
</script>

<div class="space-y-3 text-xs font-inter">
	<input
		type="text"
		bind:value={search}
		placeholder="Cari nama grup, kontak, atau nomor..."
		class="w-full px-3 py-2 bg-white border border-[#E5E5DF] rounded-xl text-xs text-[#1F2421] focus:outline-none focus:ring-1 focus:ring-[#1D5E37]"
	/>

	<div class="text-[11px] text-[#6B726D]">
		Centang nomor atau grup yang ingin dimasukkan ke cabang <strong class="text-[#1F2421]">{node.name}</strong> ({selectedIds.length} terpilih).
	</div>

	<div class="max-h-72 overflow-y-auto space-y-1.5 pr-1">
		{#if filteredTargets.length === 0}
			<div class="p-3 rounded-xl bg-[#FAF9F6] border border-dashed border-[#DCDCD5] text-[11px] text-[#6B726D]">
				Belum ada kontak atau grup terdaftar di menu Kanal.
			</div>
		{:else}
			{#each filteredTargets as t (t.id)}
				{@const lockedOwnerOnAdmin = Boolean(t.is_owner && node.parent_persona === 'admin')}
				<label
					class="flex items-start gap-2.5 p-2.5 rounded-xl bg-white border border-[#E5E5DF] {lockedOwnerOnAdmin ? 'opacity-55 cursor-not-allowed' : 'hover:border-[#1D5E37]/50 cursor-pointer'}"
					title={lockedOwnerOnAdmin ? 'Kontak utama pemilik usaha terkunci pada Induk Owner' : t.target_name}
				>
					<input
						type="checkbox"
						checked={selectedIds.includes(t.id)}
						disabled={lockedOwnerOnAdmin}
						onchange={() => toggleTarget(t.id)}
						class="mt-0.5 h-3.5 w-3.5 rounded text-[#1D5E37] border-[#D1D5DB] focus:ring-[#1D5E37]"
					/>
					<div class="min-w-0 flex-1">
						<div class="flex items-center gap-1.5">
							<span class="font-medium text-[#1F2421] truncate">{t.target_name}</span>
							<span class="px-1.5 py-0.5 rounded text-[10px] {t.channel === 'whatsapp' ? 'bg-emerald-50 text-[#1D5E37]' : 'bg-sky-50 text-sky-700'}">
								{t.channel === 'whatsapp' ? 'WA' : 'TG'}
							</span>
							<span class="text-[10px] text-[#6B726D]">
								{t.target_type === 'group' ? 'Grup' : 'DM'}
							</span>
						</div>
						<div class="text-[10px] text-[#6B726D] font-mono truncate mt-0.5">
							{t.target_id}
							{#if t.sub_persona_id && t.sub_persona_id !== node.id}
								<span class="font-sans text-amber-700 ml-1">(Di cabang lain - akan dipindah)</span>
							{/if}
						</div>
					</div>
				</label>
			{/each}
		{/if}
	</div>

	<button
		type="button"
		disabled={isSaving}
		onclick={() => onSaveTargets(selectedIds)}
		class="w-full py-2 px-3 rounded-xl bg-[#1D5E37] hover:bg-[#164A2B] disabled:opacity-50 text-white font-medium cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5"
	>
		<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
			<circle cx="9" cy="7" r="4" />
			<polyline points="16 11 18 13 22 9" />
		</svg>
		<span>{isSaving ? 'Menyimpan...' : 'Simpan Anggota Cabang'}</span>
	</button>
</div>
