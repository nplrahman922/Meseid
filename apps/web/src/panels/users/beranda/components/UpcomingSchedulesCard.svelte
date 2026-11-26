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

<div class="bg-white rounded-2xl border border-[#E5E7EB] p-5 sm:p-6 space-y-5 shadow-xs flex flex-col justify-between">
	<div class="flex items-center justify-between gap-2">
		<h2 class="text-base sm:text-lg font-intel font-medium text-[#111111]">
			Jadwal mendatang
		</h2>
		<button
			type="button"
			onclick={onOpenSchedules}
			class="text-xs font-intel font-medium text-[#0E6B2B] hover:underline cursor-pointer"
		>
			Buka Jadwal &rarr;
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
				<div class="p-3.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] space-y-1">
					<div class="text-xs sm:text-sm font-intel font-medium text-[#111111]">
						{item.title}
					</div>
					<div class="text-xs font-inter text-[#6B7280]">
						{item.timeRange}
					</div>
					<div class="text-[11px] font-intel text-[#0E6B2B]">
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
