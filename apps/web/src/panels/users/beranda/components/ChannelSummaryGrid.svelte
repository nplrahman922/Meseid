<script lang="ts">
	import type { ChannelMiniStatus } from '../beranda.types';

	interface Props {
		channels?: ChannelMiniStatus[];
		onOpenChannel?: (channel: 'whatsapp' | 'telegram' | 'google') => void;
	}

	let {
		channels = [],
		onOpenChannel
	}: Props = $props();
</script>

<div class="grid grid-cols-1 md:grid-cols-3 gap-4">
	{#each channels as item (item.channel)}
		<button
			type="button"
			onclick={() => onOpenChannel?.(item.channel)}
			class="text-left bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 space-y-2.5 hover:border-[#1D5E37]/40 transition-colors cursor-pointer"
		>
			<div class="flex items-center justify-between gap-2 w-full">
				<span class="text-sm font-inter font-semibold text-[#1F2421]">
					{item.name}
				</span>
				{#if item.status === 'connected'}
					<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-inter font-medium bg-[#EAEFE9] text-[#1D5E37] border border-[#D1E0D3]">
						<span class="w-1.5 h-1.5 rounded-full bg-[#1D5E37]"></span>
						Terhubung
					</span>
				{:else}
					<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-inter font-medium bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]">
						<span class="w-1.5 h-1.5 rounded-full bg-[#DC2626]"></span>
						Terputus
					</span>
				{/if}
			</div>

			<div class="text-xs font-intel text-[#6B7280] leading-relaxed">
				{item.detail}
			</div>

			{#if item.badgeText}
				<div class="text-[11px] font-intel text-[#4B5563]">
					{item.badgeText}
				</div>
			{/if}
		</button>
	{/each}
</div>
