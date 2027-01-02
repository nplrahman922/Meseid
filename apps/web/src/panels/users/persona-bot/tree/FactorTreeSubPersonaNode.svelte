<script lang="ts">
	import FactorTreeLeafGroup from './FactorTreeLeafGroup.svelte';
	import type { FactorTreeSubPersonaNode } from './sub-persona.types';

	interface Props {
		node: FactorTreeSubPersonaNode;
		selected?: boolean;
		compact?: boolean;
		onSelect: (id: string, tab?: 'profil' | 'kb' | 'targets' | 'flags') => void;
	}

	let { node, selected = false, compact = false, onSelect }: Props = $props();

	let isMandiri = $derived(node.kb_inheritance_mode === 'custom_only');
	let kbTotal = $derived((node.kb_ids?.length || 0) + (node.sheet_source_ids?.length || 0));
	let lineColor = $derived(isMandiri ? '#B45309' : '#1D5E37');
</script>

{#if compact}
	<button
		type="button"
		onclick={() => onSelect(node.id, 'profil')}
		class="w-full text-left p-3 rounded-xl bg-white border transition-all cursor-pointer space-y-2 {selected ? 'border-[#1D5E37] ring-2 ring-[#1D5E37]/15' : 'border-[#E5E5DF] hover:border-[#1D5E37]/50'}"
	>
		<div class="flex items-center justify-between gap-2">
			<span class="text-xs font-semibold text-[#1F2421] truncate">{node.name}</span>
			<span class="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-medium border {isMandiri ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-[#D1E0D3] bg-[#EEF5F0] text-[#1D5E37]'}">
				{isMandiri ? 'Mandiri' : 'Gabung'}
			</span>
		</div>
		<div class="flex items-center gap-2 text-[11px] text-[#6B726D]">
			<span>+{kbTotal} KB Khusus</span>
			<span>-</span>
			<span>{node.targets.length} target</span>
			{#if !node.is_active}
				<span class="px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 text-[10px]">Nonaktif</span>
			{/if}
		</div>
	</button>
{:else}
	<div class="flex flex-col items-center min-w-[175px] max-w-[230px] flex-1">
		<!-- Factor Connector Line (Solid = Gabung Induk, Dashed = Mandiri) -->
		<svg class="w-6 h-7 shrink-0" viewBox="0 0 24 28" aria-hidden="true">
			<line
				x1="12"
				y1="0"
				x2="12"
				y2="22"
				stroke={lineColor}
				stroke-width={selected ? '3' : '2'}
				stroke-dasharray={isMandiri ? '5 3' : undefined}
			/>
			<polygon points="8,20 16,20 12,27" fill={lineColor} />
		</svg>

		<button
			type="button"
			onclick={() => onSelect(node.id, 'profil')}
			class="w-full text-left p-3 rounded-xl bg-white border transition-all cursor-pointer space-y-2 shadow-2xs {selected ? 'border-[#1D5E37] ring-2 ring-[#1D5E37]/20' : 'border-[#E5E5DF] hover:border-[#1D5E37]/60'} {!node.is_active ? 'opacity-65' : ''}"
		>
			<div class="flex items-start justify-between gap-1.5">
				<span class="text-xs font-semibold text-[#1F2421] leading-snug line-clamp-2">
					{node.name}
				</span>
				<span class="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-medium border {isMandiri ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-[#D1E0D3] bg-[#EEF5F0] text-[#1D5E37]'}">
					{isMandiri ? 'Mandiri' : 'Gabung'}
				</span>
			</div>

			<div class="flex flex-wrap items-center gap-1.5 text-[11px] text-[#6B726D]">
				<span class="inline-flex items-center gap-1">
					<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
					</svg>
					+{kbTotal} KB
				</span>
				<span>-</span>
				<span>{node.targets.length} target</span>
			</div>

			<div class="flex flex-wrap gap-1 pt-0.5">
				{#if node.parent_persona === 'assistant'}
					<span class="px-1.5 py-0.5 rounded text-[10px] border {node.override_finance_mcp ? 'bg-[#EEF5F0] border-[#D1E0D3] text-[#1D5E37] font-medium' : 'bg-[#FAF9F6] border-[#E5E5DF] text-[#6B726D]'}">
						Kas: {node.override_finance_mcp ? 'ON' : 'OFF'}
					</span>
				{:else}
					<span class="px-1.5 py-0.5 rounded text-[10px] border {node.override_followup === false ? 'bg-[#FAF9F6] border-[#E5E5DF] text-[#6B726D]' : 'bg-[#EEF5F0] border-[#D1E0D3] text-[#1D5E37] font-medium'}">
						Follow-Up: {node.override_followup === false ? 'OFF' : 'Aktif'}
					</span>
				{/if}
				<span class="px-1.5 py-0.5 rounded text-[10px] bg-[#FAF9F6] border border-[#E5E5DF] text-[#6B726D]">
					{node.override_operating_hours === false ? '24/7' : 'Jam Ops'}
				</span>
			</div>
		</button>

		<svg class="w-6 h-4 shrink-0" viewBox="0 0 24 16" aria-hidden="true">
			<line x1="12" y1="0" x2="12" y2="16" stroke="#D1D5DB" stroke-width="2" />
		</svg>

		<FactorTreeLeafGroup
			targets={node.targets}
			maxVisible={3}
			onOpenAll={() => onSelect(node.id, 'targets')}
		/>
	</div>
{/if}
