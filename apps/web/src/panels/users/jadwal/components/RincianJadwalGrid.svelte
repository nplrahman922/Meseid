<script lang="ts">
	import type { ConfirmedEvent, WeeklyDaySchedule } from '../jadwal.types';

	interface Props {
		events?: ConfirmedEvent[];
		selectedDateStr?: string | null;
		onClearDateFilter?: () => void;
		onSelectEvent?: (event: ConfirmedEvent) => void;
		onDeleteEvent?: (id: string) => void;
	}

	let {
		events = [],
		selectedDateStr = null,
		onClearDateFilter,
		onSelectEvent,
		onDeleteEvent,
	}: Props = $props();

	let filteredEvents = $derived(
		selectedDateStr ? events.filter((ev) => ev.dateKey === selectedDateStr) : events
	);

	// Calculate dynamic 7 days for the current week (Senin..Minggu)
	let weeklyDays = $derived.by(() => {
		const now = new Date();
		const dayOfWeek = now.getDay() === 0 ? 7 : now.getDay();
		const monday = new Date(now);
		monday.setDate(now.getDate() - (dayOfWeek - 1));

		const dayNamesShort = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
		const result: WeeklyDaySchedule[] = [];

		for (let i = 0; i < 7; i++) {
			const d = new Date(monday);
			d.setDate(monday.getDate() + i);

			const dateNum = d.getDate();
			const dayKeyStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(dateNum).padStart(2, '0')}`;
			const dayName = `${dayNamesShort[i]} ${dateNum}`;

			const matchingEvents = events.filter((ev) => ev.dateKey === dayKeyStr);

			let eventText = 'Tidak ada acara';
			if (matchingEvents.length > 0) {
				eventText = matchingEvents.map((m) => `${m.timeRange ? m.timeRange + ' · ' : ''}${m.title}`).join(', ');
			}

			result.push({
				dayKey: `day-${i}`,
				dayName,
				dateNumber: dateNum,
				dateKey: dayKeyStr,
				eventText,
				isOff: false
			});
		}

		return result;
	});

	// Date range string for current week (e.g. "10–16 November 2026")
	let weekRangeText = $derived.by(() => {
		const now = new Date();
		const dayOfWeek = now.getDay() === 0 ? 7 : now.getDay();
		const mon = new Date(now);
		mon.setDate(now.getDate() - (dayOfWeek - 1));
		const sun = new Date(mon);
		sun.setDate(mon.getDate() + 6);

		const monthNames = [
			'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
			'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
		];

		if (mon.getMonth() === sun.getMonth()) {
			return `${mon.getDate()}–${sun.getDate()} ${monthNames[mon.getMonth()]} ${mon.getFullYear()}`;
		}
		return `${mon.getDate()} ${monthNames[mon.getMonth()]} – ${sun.getDate()} ${monthNames[sun.getMonth()]} ${sun.getFullYear()}`;
	});
</script>

<div class="grid grid-cols-1 md:grid-cols-2 gap-6">
	<!-- Left Card: Acara terkonfirmasi -->
	<div class="bg-white rounded-2xl border border-[#E5E7EB] p-5 sm:p-6 space-y-4">
		<div class="flex items-center justify-between gap-2">
			<div class="flex items-center gap-2">
				<h2 class="text-base sm:text-lg font-semibold text-[#111111]">
					{selectedDateStr ? `Acara · ${selectedDateStr}` : 'Acara terkonfirmasi'}
				</h2>
				{#if selectedDateStr}
					<button
						type="button"
						onclick={onClearDateFilter}
						class="text-[11px] font-mono text-[#16A34A] hover:underline cursor-pointer"
					>
						Semua tanggal
					</button>
				{/if}
			</div>
			<span class="text-xs font-mono text-[#6B7280]">
				{filteredEvents.length} agenda
			</span>
		</div>

		{#if filteredEvents.length === 0}
			<div class="py-12 text-center text-[#6B7280] space-y-2">
				<div class="w-10 h-10 mx-auto rounded-full bg-gray-100 flex items-center justify-center text-gray-400">
					<svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
					</svg>
				</div>
				<p class="text-xs font-sans font-medium text-[#111111]">
					{selectedDateStr ? `Tidak ada agenda pada ${selectedDateStr}` : 'Belum ada agenda terkonfirmasi'}
				</p>
				<p class="text-[11px] text-[#9CA3AF] max-w-xs mx-auto">
					Agenda dari Google Calendar atau jadwal baru yang Anda buat akan langsung muncul di sini.
				</p>
			</div>
		{:else}
			<div class="space-y-4 pt-1 font-mono text-xs">
				{#each filteredEvents as ev (ev.id)}
					<div class="space-y-1 pb-3 border-b border-[#F3F4F6] last:border-0 last:pb-0">
						<div class="flex items-center justify-between">
							<span class="font-semibold text-[#111111]">{ev.title}</span>
							<div class="flex items-center gap-2">
								<button
									type="button"
									onclick={() => onSelectEvent?.(ev)}
									class="inline-flex items-center gap-0.5 text-[#374151] hover:text-[#16A34A] transition-colors cursor-pointer"
								>
									<span>{(ev.actionLabel || 'Detail').replace(/\s*↗\s*$/, '')}</span>
									<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
										<line x1="7" y1="17" x2="17" y2="7" />
										<polyline points="7 7 17 7 17 17" />
									</svg>
								</button>
								{#if onDeleteEvent}
									<button
										type="button"
										title="Batalkan Agenda"
										aria-label="Batalkan Agenda"
										onclick={() => onDeleteEvent?.(ev.id)}
										class="p-1 rounded-md text-red-500 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
									>
										<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
											<line x1="18" y1="6" x2="6" y2="18" />
											<line x1="6" y1="6" x2="18" y2="18" />
										</svg>
									</button>
								{/if}
							</div>
						</div>
						<p class="text-[#6B7280]">
							{ev.note || `${ev.dateText || ''} ${ev.timeRange ? '· ' + ev.timeRange : ''}`}
						</p>
					</div>
				{/each}
			</div>
		{/if}
	</div>

	<!-- Right Card: Ringkasan Minggu Ini -->
	<div class="bg-white rounded-2xl border border-[#E5E7EB] p-5 sm:p-6 space-y-4">
		<div>
			<h2 class="text-base sm:text-lg font-semibold text-[#111111]">
				Ringkasan Minggu Ini
			</h2>
			<p class="text-xs font-mono text-[#6B7280] mt-0.5">
				{weekRangeText}
			</p>
		</div>

		<div class="space-y-3 pt-1 font-mono text-xs">
			{#each weeklyDays as day (day.dayKey)}
				<div class="space-y-0.5">
					<div class="font-semibold text-[#111111]">{day.dayName}</div>
					<div class="{day.eventText !== 'Tidak ada acara' ? 'text-[#16A34A] font-medium' : 'text-[#9CA3AF]'}">
						{day.eventText}
					</div>
				</div>
			{/each}
		</div>
	</div>
</div>
