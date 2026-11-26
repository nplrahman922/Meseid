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
			class="text-left bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-2.5 shadow-xs hover:border-[#0E6B2B]/40 transition-colors cursor-pointer"
		>
			<div class="flex items-center justify-between gap-2 w-full">
				<span class="text-sm font-intel font-medium text-[#111111]">
					{item.name}
				</span>
				{#if item.status === 'connected'}
					<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-intel font-medium bg-[#E8F9E6] text-[#0E6B2B] border border-[#C6F0C2]">
						<span class="w-1.5 h-1.5 rounded-full bg-[#1ED10E]"></span>
						Terhubung
					</span>
				{:else}
					<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-intel font-medium bg-[#FEF2F2] text-[#EF4444] border border-[#FCA5A5]">
						<span class="w-1.5 h-1.5 rounded-full bg-[#EF4444]"></span>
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
