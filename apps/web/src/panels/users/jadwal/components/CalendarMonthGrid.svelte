<script lang="ts">
	import type { UnifiedCalendarItem } from '../jadwal.types';
	import { DAY_HEADERS_MON_FIRST, type CalendarGridCell } from '../jadwal-calendar.util';

	interface Props {
		cells: CalendarGridCell[];
		selectedDateKey: string;
		onSelectDate: (dateKey: string) => void;
		onQuickAddDate: (dateKey: string) => void;
	}

	let { cells = [], selectedDateKey, onSelectDate, onQuickAddDate }: Props = $props();

	function itemPillClass(item: UnifiedCalendarItem): string {
		if (item.kind === 'pending') return 'bg-amber-50 text-amber-800 border-amber-200';
		if (item.category === 'reminder') return 'bg-sky-50 text-sky-800 border-sky-200';
		return 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]';
	}
</script>

<div class="overflow-x-auto">
	<div class="min-w-[540px] space-y-1.5">
		<div class="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold uppercase tracking-wide text-[#6B7280] pb-1">
			{#each DAY_HEADERS_MON_FIRST as d, idx (d)}
				<div class={idx >= 5 ? 'text-[#16A34A]' : ''}>{d}</div>
			{/each}
		</div>

		<div class="grid grid-cols-7 gap-1.5">
			{#each cells as cell (cell.dateKey)}
				{@const isSelected = cell.dateKey === selectedDateKey}
				<div
					role="button"
					tabindex="0"
					onclick={() => onSelectDate(cell.dateKey)}
					onkeydown={(e) => {
						if (e.key === 'Enter' || e.key === ' ') {
							e.preventDefault();
							onSelectDate(cell.dateKey);
						}
					}}
					class="group relative min-h-[86px] sm:min-h-[96px] rounded-xl border p-1.5 flex flex-col justify-between cursor-pointer transition-all {isSelected
						? 'border-[#16A34A] bg-[#F0FDF4]/60 ring-1 ring-[#16A34A]'
						: 'border-[#E5E7EB] bg-white hover:border-[#16A34A]/50'} {cell.inCurrentMonth ? '' : 'opacity-45 bg-[#F9FAFB]'}"
				>
					<div class="flex items-center justify-between gap-1">
						<span
							class="w-6 h-6 rounded-full flex items-center justify-center text-xs font-mono font-semibold {cell.isToday
								? 'bg-[#16A34A] text-white'
								: 'text-[#111111]'}"
						>
							{cell.dayNumber}
						</span>
						<div class="flex items-center gap-1">
							{#if cell.items.length > 0}
								<span class="text-[10px] font-mono px-1.5 rounded-full bg-[#F9FAFB] border border-[#E5E7EB] text-[#4B5563]">
									{cell.items.length}
								</span>
							{/if}
							<button
								type="button"
								onclick={(e) => {
									e.stopPropagation();
									onQuickAddDate(cell.dateKey);
								}}
								title="Jadwalkan agenda pada {cell.dateKey}"
								class="opacity-0 group-hover:opacity-100 focus:opacity-100 w-5 h-5 rounded-md bg-[#F0FDF4] border border-[#BBF7D0] text-[#16A34A] text-xs font-bold flex items-center justify-center cursor-pointer transition-opacity"
							>
								+
							</button>
						</div>
					</div>

					<div class="space-y-1 mt-1 overflow-hidden">
						{#each cell.items.slice(0, 2) as ev (ev.id)}
							<div class="text-[10px] leading-tight truncate px-1.5 py-0.5 rounded border {itemPillClass(ev)}">
								<span class="font-mono">{ev.startTime}</span> {ev.title}
							</div>
						{/each}
						{#if cell.items.length > 2}
							<div class="text-[10px] font-mono text-[#6B7280] px-1">
								+{cell.items.length - 2} agenda lainnya
							</div>
						{/if}
					</div>
				</div>
			{/each}
		</div>
	</div>
</div>
