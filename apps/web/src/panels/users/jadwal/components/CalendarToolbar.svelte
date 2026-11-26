<script lang="ts">
	import type { CalendarFilterMode, CalendarViewMode } from '../jadwal.types';

	interface Props {
		viewMode: CalendarViewMode;
		filterMode: CalendarFilterMode;
		periodHeading: string;
		todayLabel: string;
		onPrev: () => void;
		onToday: () => void;
		onNext: () => void;
		onSelectViewMode: (mode: CalendarViewMode) => void;
		onSelectFilterMode: (filter: CalendarFilterMode) => void;
		onAddSchedule: () => void;
	}

	let {
		viewMode,
		filterMode,
		periodHeading,
		todayLabel,
		onPrev,
		onToday,
		onNext,
		onSelectViewMode,
		onSelectFilterMode,
		onAddSchedule
	}: Props = $props();

	const filters: { id: CalendarFilterMode; label: string }[] = [
		{ id: 'all', label: 'Semua' },
		{ id: 'confirmed', label: 'Terkonfirmasi' },
		{ id: 'pending', label: 'Menunggu' }
	];
</script>

<div class="flex flex-wrap items-center justify-between gap-3">
	<div class="flex flex-wrap items-center gap-2.5">
		<div class="inline-flex items-center rounded-xl border border-[#D1D5DB] bg-white overflow-hidden text-xs">
			<button
				type="button"
				onclick={onPrev}
				title="Periode sebelumnya"
				class="px-3 py-1.5 text-[#374151] hover:bg-[#F9FAFB] transition-colors cursor-pointer border-r border-[#E5E7EB]"
			>
				‹
			</button>
			<button
				type="button"
				onclick={onToday}
				class="px-3.5 py-1.5 font-medium text-[#111111] hover:bg-[#F9FAFB] transition-colors cursor-pointer"
			>
				Hari ini · {todayLabel}
			</button>
			<button
				type="button"
				onclick={onNext}
				title="Periode berikutnya"
				class="px-3 py-1.5 text-[#374151] hover:bg-[#F9FAFB] transition-colors cursor-pointer border-l border-[#E5E7EB]"
			>
				›
			</button>
		</div>

		<h2 class="text-base sm:text-lg font-semibold text-[#111111]">
			{periodHeading}
		</h2>
	</div>

	<div class="flex flex-wrap items-center gap-2.5">
		<div class="inline-flex items-center p-0.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] text-[11px]">
			{#each filters as f (f.id)}
				<button
					type="button"
					onclick={() => onSelectFilterMode(f.id)}
					class="px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer {filterMode === f.id
						? 'bg-white text-[#111111] border border-[#E5E7EB] shadow-2xs'
						: 'text-[#6B7280] hover:text-[#111111]'}"
				>
					{f.label}
				</button>
			{/each}
		</div>

		<div class="inline-flex items-center p-1 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] text-xs">
			<button
				type="button"
				onclick={() => onSelectViewMode('bulan')}
				class="px-3.5 py-1 rounded-lg font-medium transition-colors cursor-pointer {viewMode === 'bulan'
					? 'bg-[#16A34A] text-white'
					: 'text-[#6B7280] hover:text-[#111111]'}"
			>
				Bulan
			</button>
			<button
				type="button"
				onclick={() => onSelectViewMode('minggu')}
				class="px-3.5 py-1 rounded-lg font-medium transition-colors cursor-pointer {viewMode === 'minggu'
					? 'bg-[#16A34A] text-white'
					: 'text-[#6B7280] hover:text-[#111111]'}"
			>
				Minggu
			</button>
		</div>

		<button
			type="button"
			onclick={onAddSchedule}
			class="px-3.5 sm:px-4 py-2 text-xs font-medium text-white bg-[#16A34A] hover:bg-[#15803D] rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
		>
			<span class="text-sm font-bold leading-none">+</span>
			Tambah Agenda
		</button>
	</div>
</div>
