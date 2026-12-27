<script lang="ts">
	import type { UnifiedCalendarItem } from '../jadwal.types';
	import { DAY_HEADERS_MON_FIRST, type CalendarGridCell } from '../jadwal-calendar.util';

	interface Props {
		cells: CalendarGridCell[];
		selectedDateKey: string;
		onSelectDate: (dateKey: string) => void;
		onQuickAddDate: (dateKey: string) => void;
		onSelectItem: (item: UnifiedCalendarItem) => void;
	}

	let {
		cells = [],
		selectedDateKey,
		onSelectDate,
		onQuickAddDate,
		onSelectItem
	}: Props = $props();

	function cardStyle(item: UnifiedCalendarItem): string {
		if (item.kind === 'pending') return 'bg-amber-50 text-amber-900 border-amber-200 hover:border-amber-400';
		if (item.category === 'reminder') return 'bg-sky-50 text-sky-900 border-sky-200 hover:border-sky-400';
		return 'bg-[#EEF5F0] text-[#14532D] border-[#D1E0D3] hover:border-[#16A34A]';
	}
</script>

<div class="grid grid-cols-1 sm:grid-cols-7 gap-2">
	{#each cells as cell, idx (cell.dateKey)}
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
			class="min-h-[210px] rounded-xl border p-2.5 flex flex-col justify-between cursor-pointer transition-all {isSelected
				? 'border-[#16A34A] bg-[#EEF5F0]/60 ring-1 ring-[#16A34A]'
				: 'border-[#E5E5DF] bg-white hover:border-[#16A34A]/50'}"
		>
			<div class="space-y-2.5">
				<div class="flex items-center justify-between border-b border-[#F3F3EE] pb-2">
					<div>
						<div class="text-[11px] font-semibold uppercase text-[#6B726D]">{DAY_HEADERS_MON_FIRST[idx]}</div>
						<div class="text-base font-mono font-semibold {cell.isToday ? 'text-[#16A34A]' : 'text-[#1F2421]'}">
							{cell.dayNumber}
						</div>
					</div>
					<button
						type="button"
						onclick={(e) => {
							e.stopPropagation();
							onQuickAddDate(cell.dateKey);
						}}
						title="Jadwalkan agenda pada {cell.dateKey}"
						class="w-6 h-6 rounded-lg border border-[#E5E5DF] bg-[#FAF9F6] hover:border-[#16A34A] hover:text-[#16A34A] text-xs font-bold text-[#374151] cursor-pointer transition-colors"
					>
						+
					</button>
				</div>

				<div class="space-y-1.5">
					{#if cell.items.length === 0}
						<div class="text-[11px] text-[#8A918C] py-5 text-center">Belum ada agenda</div>
					{:else}
						{#each cell.items as ev (ev.id)}
							<button
								type="button"
								onclick={(e) => {
									e.stopPropagation();
									onSelectDate(cell.dateKey);
									onSelectItem(ev);
								}}
								class="w-full text-left p-2 rounded-lg border text-[11px] space-y-0.5 cursor-pointer transition-colors {cardStyle(ev)}"
							>
								<div class="font-mono font-semibold">{ev.startTime}{ev.endTime ? `–${ev.endTime}` : ''}</div>
								<div class="font-medium leading-snug line-clamp-2">{ev.title}</div>
								<div class="text-[10px] opacity-80 truncate">{ev.sourceLabel}</div>
							</button>
						{/each}
					{/if}
				</div>
			</div>
		</div>
	{/each}
</div>
