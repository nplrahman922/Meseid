<script lang="ts">
	import { onMount } from 'svelte';
	import { listSubPersonas } from '../../persona-bot/tree/sub-persona-api.service';
	import type { SubPersonaItem } from '../../persona-bot/tree/sub-persona.types';

	interface Props {
		isInternal: boolean;
		visibilityScope: 'root' | 'sub_persona_only';
		selectedSubPersonaIds: string[];
		onChangeScope: (scope: 'root' | 'sub_persona_only') => void;
		onChangeSubIds: (ids: string[]) => void;
	}

	let {
		isInternal = false,
		visibilityScope = 'root',
		selectedSubPersonaIds = [],
		onChangeScope,
		onChangeSubIds
	}: Props = $props();

	let subPersonas = $state<SubPersonaItem[]>([]);
	let loaded = $state(false);

	onMount(async () => {
		try {
			subPersonas = await listSubPersonas();
		} catch {
			subPersonas = [];
		} finally {
			loaded = true;
		}
	});

	let eligibleSubs = $derived(
		subPersonas.filter((sp) => !(isInternal && sp.parent_persona === 'admin'))
	);

	function toggleSub(id: string) {
		const next = selectedSubPersonaIds.includes(id)
			? selectedSubPersonaIds.filter((x) => x !== id)
			: [...selectedSubPersonaIds, id];
		onChangeSubIds(next);
	}
</script>

{#if loaded && subPersonas.length > 0}
	<div class="p-3 rounded-xl bg-[#FAF9F6] border border-[#E5E5DF] space-y-2.5 text-xs font-inter">
		<div class="space-y-1">
			<span class="block font-medium text-[#1F2421]">Cakupan Persona (Pohon Faktor)</span>
			<div class="grid grid-cols-2 gap-2">
				<button
					type="button"
					onclick={() => onChangeScope('root')}
					class="px-3 py-1.5 rounded-lg border text-left cursor-pointer {visibilityScope === 'root' ? 'border-[#1D5E37] bg-[#EEF5F0] text-[#1D5E37] font-medium' : 'border-[#E5E5DF] bg-white text-[#4B5563]'}"
				>
					Induk (Global)
				</button>
				<button
					type="button"
					onclick={() => onChangeScope('sub_persona_only')}
					class="px-3 py-1.5 rounded-lg border text-left cursor-pointer {visibilityScope === 'sub_persona_only' ? 'border-[#1D5E37] bg-[#EEF5F0] text-[#1D5E37] font-medium' : 'border-[#E5E5DF] bg-white text-[#4B5563]'}"
				>
					Khusus Sub-Persona
				</button>
			</div>
		</div>

		{#if visibilityScope === 'sub_persona_only'}
			<div class="space-y-1.5">
				<span class="block text-[11px] text-[#6B726D]">
					Pilih cabang sub-persona (tidak akan muncul di Induk):
				</span>
				<div class="flex flex-wrap gap-1.5">
					{#each eligibleSubs as sp (sp.id)}
						{@const active = selectedSubPersonaIds.includes(sp.id)}
						<button
							type="button"
							onclick={() => toggleSub(sp.id)}
							class="px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer transition-colors {active ? 'border-[#1D5E37] bg-[#1D5E37] text-white font-medium' : 'border-[#D1D5DB] bg-white text-[#374151] hover:border-[#1D5E37]'}"
						>
							{sp.name} ({sp.parent_persona === 'assistant' ? 'Owner' : 'Toko'})
						</button>
					{/each}
				</div>
			</div>
		{/if}
	</div>
{/if}
