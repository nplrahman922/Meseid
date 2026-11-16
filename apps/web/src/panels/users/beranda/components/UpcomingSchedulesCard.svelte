<script lang="ts">
	import type { UpcomingScheduleItem } from '../beranda.types';

	interface Props {
		schedules?: UpcomingScheduleItem[];
		conflictWarning?: string;
		onOpenSchedules?: () => void;
	}

	let {
		schedules = [],
		conflictWarning = '',
		onOpenSchedules
	}: Props = $props();
</script>

<div class="bg-white rounded-2xl border border-[#E5E7EB] p-5 sm:p-6 space-y-6 shadow-xs">
	<!-- Card Title -->
	<h2 class="text-base sm:text-lg font-intel font-medium text-[#111111]">
		Jadwal mendatang
	</h2>

	<!-- Schedules Grid (2 Columns) -->
	{#if schedules.length === 0}
		<p class="text-xs font-inter text-[#6B7280]">
			Belum ada jadwal mendatang yang terkonfirmasi.
		</p>
	{:else}
		<div class="grid grid-cols-1 md:grid-cols-2 gap-6">
			{#each schedules as item (item.id)}
				<div class="space-y-1">
					<div class="text-xs sm:text-sm font-intel font-medium text-[#111111]">
						{item.title}
					</div>
					<div class="text-xs font-inter text-[#6B7280]">
						{item.timeRange} · {item.statusOrType}
					</div>
				</div>
			{/each}
		</div>
	{/if}

	<!-- Bottom Action & Conflict Warning -->
	<div class="flex flex-wrap items-center gap-4 pt-2">
		<button
			type="button"
			onclick={onOpenSchedules}
			class="px-4 py-2 text-xs sm:text-sm font-intel font-medium text-[#111111] bg-white border border-[#111111] rounded-xl hover:bg-[#F3F4F6] transition-colors cursor-pointer"
		>
			Buka Jadwal
		</button>
		{#if conflictWarning}
			<span class="text-xs font-inter text-amber-700">
				{conflictWarning}
			</span>
		{/if}
	</div>
</div>
