<script lang="ts">
	import type {
		CalendarFilterMode,
		CalendarViewMode,
		ConfirmedEvent,
		OrderInquiry,
		UnifiedCalendarItem
	} from '../jadwal.types';
	import { toLocalDateKey } from '../jadwal-api.service';
	import {
		MONTH_NAMES_ID,
		buildMonthGridCells,
		buildUnifiedCalendarItems,
		buildWeekGridCells,
		formatMonthHeading,
		formatWeekRangeHeading,
		parseDateKey,
		shiftDateKeyDays,
		shiftMonthKey
	} from '../jadwal-calendar.util';
	import CalendarToolbar from './CalendarToolbar.svelte';
	import CalendarMonthGrid from './CalendarMonthGrid.svelte';
	import CalendarWeekGrid from './CalendarWeekGrid.svelte';
	import SelectedDayInspector from './SelectedDayInspector.svelte';

	interface Props {
		events?: ConfirmedEvent[];
		inquiries?: OrderInquiry[];
		ownerTimezone?: string;
		viewMode?: CalendarViewMode;
		selectedDateStr?: string | null;
		onChangeViewMode?: (mode: CalendarViewMode) => void;
		onSelectDate?: (dateStr: string) => void;
		onAddScheduleAtDate?: (dateStr: string) => void;
		onSelectEvent?: (event: ConfirmedEvent) => void;
		onDeleteEvent?: (id: string) => void;
		onInquiryAction?: (inquiryId: string, action: string) => void;
	}

	let {
		events = [],
		inquiries = [],
		ownerTimezone = 'Asia/Jakarta',
		viewMode = $bindable('bulan'),
		selectedDateStr = null,
		onChangeViewMode,
		onSelectDate,
		onAddScheduleAtDate,
		onSelectEvent,
		onDeleteEvent,
		onInquiryAction
	}: Props = $props();

	let todayKey = $derived(toLocalDateKey(new Date().toISOString(), ownerTimezone));
	let cursorDateKey = $state<string>('');
	let filterMode = $state<CalendarFilterMode>('all');

	$effect(() => {
		if (!cursorDateKey && todayKey) {
			cursorDateKey = todayKey;
		}
	});

	let effectiveSelectedKey = $derived(selectedDateStr || todayKey);
	let effectiveCursorKey = $derived(cursorDateKey || effectiveSelectedKey);

	let todayLabel = $derived.by(() => {
		const { monthIndex0, day } = parseDateKey(todayKey);
		return `${day} ${MONTH_NAMES_ID[monthIndex0].slice(0, 3)}`;
	});

	let unifiedItems = $derived(buildUnifiedCalendarItems(events, inquiries, ownerTimezone, filterMode));
	let periodHeading = $derived(
		viewMode === 'bulan' ? formatMonthHeading(effectiveCursorKey) : formatWeekRangeHeading(effectiveCursorKey)
	);
	let gridCells = $derived(
		viewMode === 'bulan'
			? buildMonthGridCells(effectiveCursorKey, todayKey, unifiedItems)
			: buildWeekGridCells(effectiveCursorKey, todayKey, unifiedItems)
	);
	let inspectorItems = $derived(unifiedItems.filter((item) => item.dateKey === effectiveSelectedKey));

	function handleSelectDate(key: string) {
		cursorDateKey = key;
		onSelectDate?.(key);
	}

	function handleItemClick(item: UnifiedCalendarItem) {
		if (item.rawEvent) {
			onSelectEvent?.(item.rawEvent);
		}
	}
</script>

<section class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-5">
	<CalendarToolbar
		{viewMode}
		{filterMode}
		{periodHeading}
		{todayLabel}
		onPrev={() => {
			cursorDateKey = viewMode === 'bulan' ? shiftMonthKey(effectiveCursorKey, -1) : shiftDateKeyDays(effectiveCursorKey, -7);
		}}
		onToday={() => {
			cursorDateKey = todayKey;
			onSelectDate?.(todayKey);
		}}
		onNext={() => {
			cursorDateKey = viewMode === 'bulan' ? shiftMonthKey(effectiveCursorKey, 1) : shiftDateKeyDays(effectiveCursorKey, 7);
		}}
		onSelectViewMode={(mode) => {
			viewMode = mode;
			onChangeViewMode?.(mode);
		}}
		onSelectFilterMode={(f) => (filterMode = f)}
		onAddSchedule={() => onAddScheduleAtDate?.(effectiveSelectedKey)}
	/>

	<div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
		<div class="lg:col-span-8 space-y-3">
			{#if viewMode === 'bulan'}
				<CalendarMonthGrid
					cells={gridCells}
					selectedDateKey={effectiveSelectedKey}
					onSelectDate={handleSelectDate}
					onQuickAddDate={(dateKey) => onAddScheduleAtDate?.(dateKey)}
				/>
			{:else}
				<CalendarWeekGrid
					cells={gridCells}
					selectedDateKey={effectiveSelectedKey}
					onSelectDate={handleSelectDate}
					onQuickAddDate={(dateKey) => onAddScheduleAtDate?.(dateKey)}
					onSelectItem={handleItemClick}
				/>
			{/if}

			<div class="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] font-mono text-[#6B726D]">
				<div class="flex flex-wrap items-center gap-4">
					<span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded bg-[#16A34A]"></span> Terkonfirmasi</span>
					<span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded bg-sky-500"></span> Pengingat Internal</span>
					<span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded bg-amber-500"></span> Menunggu Konfirmasi</span>
				</div>
				<span>Pilih tanggal untuk meninjau rincian atau menambah agenda</span>
			</div>
		</div>

		<div class="lg:col-span-4">
			<SelectedDayInspector
				selectedDateKey={effectiveSelectedKey}
				{todayKey}
				items={inspectorItems}
				onAddAtDate={(dateKey) => onAddScheduleAtDate?.(dateKey)}
				onSelectEvent={(ev) => onSelectEvent?.(ev)}
				onDeleteEvent={(id) => onDeleteEvent?.(id)}
				{onInquiryAction}
			/>
		</div>
	</div>
</section>
