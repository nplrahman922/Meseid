<script lang="ts">
	import type { UpcomingScheduleItem } from '../beranda.types';

	interface Props {
		schedules?: UpcomingScheduleItem[];
		conflictWarning?: string;
		loading?: boolean;
		onOpenSchedules?: () => void;
	}

	let {
		schedules = [],
		conflictWarning = '',
		loading = false,
		onOpenSchedules
	}: Props = $props();
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-5 flex flex-col justify-between">
	<div class="flex items-center justify-between gap-2">
		<h2 class="text-base font-inter font-semibold text-[#1F2421]">
			Jadwal mendatang
		</h2>
		<button
			type="button"
			onclick={onOpenSchedules}
			class="inline-flex items-center gap-1 text-xs font-inter font-medium text-[#1D5E37] hover:underline cursor-pointer"
		>
			<span>Buka Jadwal</span>
			<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<line x1="5" y1="12" x2="19" y2="12" />
				<polyline points="12 5 19 12 12 19" />
			</svg>
		</button>
	</div>

	{#if loading && schedules.length === 0}
		<div class="h-24 rounded-xl bg-[#F3F4F6] animate-pulse"></div>
	{:else if schedules.length === 0}
		<p class="text-xs font-inter text-[#6B7280]">
			Belum ada jadwal mendatang yang terkonfirmasi.
		</p>
	{:else}
		<div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
			{#each schedules as item (item.id)}
				<div class="p-3.5 rounded-xl bg-white border border-[#E5E5DF] space-y-1">
					<div class="text-xs sm:text-sm font-inter font-medium text-[#1F2421]">
						{item.title}
					</div>
					<div class="text-xs font-inter text-[#6B726D]">
						{item.timeRange}
					</div>
					<div class="text-[11px] font-inter font-medium text-[#1D5E37]">
						{item.statusOrType}
					</div>
				</div>
			{/each}
		</div>
	{/if}

	{#if conflictWarning}
		<div class="text-xs font-inter text-amber-700 pt-1">
			{conflictWarning}
		</div>
	{/if}
</div>
