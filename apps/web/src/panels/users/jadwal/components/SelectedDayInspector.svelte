<script lang="ts">
	import type { ConfirmedEvent, UnifiedCalendarItem } from '../jadwal.types';
	import { formatSelectedDateHeading } from '../jadwal-calendar.util';

	interface Props {
		selectedDateKey: string;
		todayKey: string;
		items: UnifiedCalendarItem[];
		onAddAtDate: (dateKey: string) => void;
		onSelectEvent: (event: ConfirmedEvent) => void;
		onDeleteEvent: (id: string) => void;
		onInquiryAction?: (inquiryId: string, action: string) => void;
	}

	let {
		selectedDateKey,
		todayKey,
		items = [],
		onAddAtDate,
		onSelectEvent,
		onDeleteEvent,
		onInquiryAction
	}: Props = $props();

	let heading = $derived(formatSelectedDateHeading(selectedDateKey));
	let isToday = $derived(selectedDateKey === todayKey);

	function badgeClass(item: UnifiedCalendarItem): string {
		if (item.kind === 'pending') return 'bg-amber-50 text-amber-800 border-amber-200';
		if (item.category === 'reminder') return 'bg-sky-50 text-sky-800 border-sky-200';
		return 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]';
	}
</script>

<aside class="rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 sm:p-5 space-y-4">
	<div class="flex items-start justify-between gap-2 border-b border-[#E5E7EB] pb-3">
		<div>
			<span class="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">Rincian Agenda Harian</span>
			<h3 class="text-base font-semibold text-[#111111] mt-0.5">
				{heading}{isToday ? ' · Hari Ini' : ''}
			</h3>
		</div>
		<span class="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-white border border-[#E5E7EB] text-[#4B5563]">
			{items.length} agenda
		</span>
	</div>

	{#if items.length === 0}
		<div class="rounded-xl border border-[#E5E7EB] bg-white p-5 text-center space-y-1.5">
			<div class="text-xs font-semibold text-[#111111]">Belum ada agenda terjadwal</div>
			<p class="text-[11px] text-[#6B7280] leading-relaxed">
				Tanggal ini masih tersedia untuk menerima jadwal kegiatan atau reservasi baru.
			</p>
		</div>
	{:else}
		<div class="space-y-2.5 max-h-[420px] overflow-y-auto pr-0.5">
			{#each items as item (item.id)}
				<div class="rounded-xl border border-[#E5E7EB] bg-white p-3.5 space-y-2">
					<div class="flex items-center justify-between gap-2 text-[11px]">
						<span class="font-mono font-semibold text-[#16A34A]">{item.timeRange}</span>
						<span class="px-2 py-0.5 rounded-full border {badgeClass(item)}">{item.sourceLabel}</span>
					</div>

					<div class="text-xs font-semibold text-[#111111] leading-snug">
						{item.title}
						{#if item.hasCollision}
							<span class="text-amber-700 font-normal"> (Potensi Bentrok)</span>
						{/if}
					</div>

					{#if item.rawEvent}
						{@const ev = item.rawEvent}
						<div class="flex items-center justify-between pt-1 border-t border-[#F3F4F6] text-[11px]">
							<button
								type="button"
								onclick={() => onSelectEvent(ev)}
								class="inline-flex items-center gap-1 text-[#16A34A] hover:underline font-medium cursor-pointer"
							>
								<span>Lihat Rincian &amp; Pengingat</span>
								<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
									<line x1="7" y1="17" x2="17" y2="7" />
									<polyline points="7 7 17 7 17 17" />
								</svg>
							</button>
							<button
								type="button"
								onclick={() => onDeleteEvent(ev.id)}
								title="Batalkan agenda"
								aria-label="Batalkan agenda"
								class="p-1 rounded-md text-[#6B7280] hover:text-red-600 hover:bg-red-50 cursor-pointer transition-colors"
							>
								<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
									<polyline points="3 6 5 6 21 6" />
									<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
								</svg>
							</button>
						</div>
					{:else if item.rawInquiry && onInquiryAction}
						{@const inq = item.rawInquiry}
						<div class="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#F3F4F6] text-[11px]">
							<button
								type="button"
								onclick={() => onInquiryAction?.(inq.id, 'setujui')}
								class="px-2.5 py-1 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-medium cursor-pointer"
							>
								Setujui
							</button>
							<button
								type="button"
								onclick={() => onInquiryAction?.(inq.id, 'usul_waktu')}
								class="px-2.5 py-1 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] text-[#111111] font-medium cursor-pointer"
							>
								Usulkan Waktu
							</button>
							<button
								type="button"
								onclick={() => onInquiryAction?.(inq.id, 'tolak')}
								class="px-2.5 py-1 rounded-lg text-[#6B7280] hover:text-red-600 cursor-pointer"
							>
								Tolak
							</button>
						</div>
					{/if}
				</div>
			{/each}
		</div>
	{/if}

	<button
		type="button"
		onclick={() => onAddAtDate(selectedDateKey)}
		class="w-full py-2.5 px-3 rounded-xl border border-dashed border-[#16A34A] bg-white text-[#16A34A] hover:bg-[#F0FDF4] text-xs font-semibold cursor-pointer transition-colors"
	>
		+ Jadwalkan Agenda pada Tanggal Ini
	</button>
</aside>
