<script lang="ts">
	import type { FactorTreeTargetLeaf } from './sub-persona.types';

	interface Props {
		targets: FactorTreeTargetLeaf[];
		maxVisible?: number;
		emptyLabel?: string;
		onOpenAll?: () => void;
	}

	let {
		targets = [],
		maxVisible = 3,
		emptyLabel = 'Belum ada nomor/grup',
		onOpenAll
	}: Props = $props();

	let visibleTargets = $derived(targets.slice(0, maxVisible));
	let remainingCount = $derived(Math.max(0, targets.length - visibleTargets.length));
</script>

<div class="w-full space-y-1">
	{#if visibleTargets.length === 0}
		<div class="px-2.5 py-1.5 rounded-lg border border-dashed border-[#DCDCD5] text-[11px] text-[#6B726D] text-center bg-[#FAF9F6]">
			{emptyLabel}
		</div>
	{:else}
		{#each visibleTargets as t (t.id)}
			<div
				class="px-2.5 py-1.5 rounded-lg bg-[#FAF9F6] border border-[#E5E5DF] flex items-center gap-1.5 text-[11px] text-[#1F2421]"
				title={`${t.target_name} (${t.channel === 'whatsapp' ? 'WhatsApp' : 'Telegram'} - ${t.target_type === 'group' ? 'Grup' : 'Personal'})`}
			>
				{#if t.channel === 'whatsapp'}
					<svg class="w-3 h-3 text-[#1D5E37] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
					</svg>
				{:else}
					<svg class="w-3 h-3 text-sky-600 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="m22 2-7 20-4-9-9-4Z" />
						<path d="M22 2 11 13" />
					</svg>
				{/if}
				<span class="truncate flex-1 font-medium">{t.target_name}</span>
				<span class="text-[10px] text-[#6B726D] shrink-0">
					{t.target_type === 'group' ? 'Grup' : 'DM'}
				</span>
			</div>
		{/each}

		{#if remainingCount > 0}
			<button
				type="button"
				onclick={() => onOpenAll?.()}
				class="w-full px-2.5 py-1.5 rounded-lg border border-dashed border-[#1D5E37]/40 bg-[#EEF5F0]/60 text-[11px] font-medium text-[#1D5E37] hover:bg-[#EAEFE9] transition-colors cursor-pointer"
			>
				+{remainingCount} lainnya
			</button>
		{/if}
	{/if}
</div>
