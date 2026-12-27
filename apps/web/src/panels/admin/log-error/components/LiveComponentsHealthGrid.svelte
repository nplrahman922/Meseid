<script lang="ts">
	import type { AdminLiveComponentHealth } from '../log-error.types';

	interface Props {
		components: AdminLiveComponentHealth[];
		activeComponentFilter: string;
		onSelectComponent: (componentFilter: string) => void;
	}

	let { components, activeComponentFilter, onSelectComponent }: Props = $props();

	function statusDot(status: AdminLiveComponentHealth['status']): string {
		if (status === 'healthy') return 'bg-emerald-500';
		if (status === 'degraded') return 'bg-amber-500';
		if (status === 'offline') return 'bg-red-500';
		return 'bg-slate-400';
	}

	function statusBadge(status: AdminLiveComponentHealth['status']): string {
		if (status === 'healthy') return 'bg-[#E9F9EA] text-[#1B4332] border-[#D5E2D9]';
		if (status === 'degraded') return 'bg-amber-50 text-amber-800 border-amber-200';
		if (status === 'offline') return 'bg-red-100 text-red-800 border-red-200';
		return 'bg-slate-100 text-slate-600 border-slate-200';
	}

	function statusLabel(status: AdminLiveComponentHealth['status']): string {
		if (status === 'healthy') return 'Sehat';
		if (status === 'degraded') return 'Perlu Perhatian';
		if (status === 'offline') return 'Offline';
		return 'Non-aktif';
	}
</script>

{#if components.length > 0}
	<div class="px-5 py-4 bg-[#F7F8F6] border-b border-[#F4F5F3]">
		<div class="flex items-center justify-between gap-2 mb-2.5">
			<p class="text-[11px] font-semibold uppercase tracking-wide text-[#6B726D]">
				Status Kesehatan Komponen Sistem (Live &amp; 24 Jam)
			</p>
			<span class="text-[11px] text-[#6B726D]">
				{components.filter((c) => c.status === 'healthy').length}/{components.length} komponen sehat
			</span>
		</div>

		<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
			{#each components as item (item.id)}
				{@const isSelected = Boolean(item.componentFilter && activeComponentFilter === item.componentFilter)}
				<button
					type="button"
					disabled={!item.componentFilter}
					onclick={() => item.componentFilter && onSelectComponent(item.componentFilter)}
					class="text-left p-3 rounded-xl border bg-white transition {isSelected ? 'border-[#1B4332] ring-1 ring-[#1B4332]/20' : 'border-[#E4E6E2]'} {item.componentFilter ? 'hover:border-[#1B4332] cursor-pointer' : 'cursor-default'}"
				>
					<div class="flex items-center justify-between gap-2">
						<div class="flex items-center gap-1.5 min-w-0">
							<span class="w-2 h-2 rounded-full shrink-0 {statusDot(item.status)}"></span>
							<span class="text-xs font-bold text-[#111827] truncate">{item.label}</span>
						</div>
						<span class="px-1.5 py-0.5 text-[10px] font-semibold rounded-full border shrink-0 {statusBadge(item.status)}">
							{statusLabel(item.status)}
						</span>
					</div>
					<p class="text-[11px] text-[#4B5563] mt-1.5 truncate" title={item.detail}>
						{item.detail}
					</p>
					<div class="mt-2 flex items-center justify-between text-[10px] text-[#6B726D]">
						<span>
							24j: <strong class={item.errors24h > 0 ? 'text-red-600' : 'text-[#374151]'}>{item.errors24h} err</strong>
							· <strong class={item.warns24h > 0 ? 'text-amber-600' : 'text-[#374151]'}>{item.warns24h} warn</strong>
						</span>
						{#if item.componentFilter}
							<span class="inline-flex items-center gap-1 text-[#1B4332] font-medium">
								<span>Filter log</span>
								<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>
							</span>
						{/if}
					</div>
				</button>
			{/each}
		</div>
	</div>
{/if}
