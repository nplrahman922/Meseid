<script lang="ts">
	import type { ScheduleException } from '../jam-operasional.types';

	interface Props {
		exceptions?: ScheduleException[];
		onAddException?: () => void;
		onEditException?: (item: ScheduleException) => void;
		onDeleteException?: (id: string) => void;
	}

	let {
		exceptions = [],
		onAddException,
		onEditException,
		onDeleteException
	}: Props = $props();
</script>

<div class="bg-white rounded-2xl border border-[#E5E7EB] p-5 sm:p-6 space-y-4 shadow-xs">
	<!-- Card Title -->
	<h2 class="text-base sm:text-lg font-intel font-medium text-[#111111]">
		Pengecualian tanggal
	</h2>

	<!-- Exceptions List -->
	{#if exceptions.length > 0}
		<div class="space-y-3">
			{#each exceptions as item (item.id)}
				<div class="space-y-1 pb-3 border-b border-[#F3F4F6] last:border-b-0 last:pb-0">
					<div class="flex items-center justify-between text-xs sm:text-sm font-intel font-medium text-[#111111]">
						<span>{item.dateLabel}</span>
						<div class="inline-flex items-center gap-1">
							<button
								type="button"
								title="Edit pengecualian"
								aria-label="Edit pengecualian"
								onclick={() => onEditException?.(item)}
								class="p-1.5 rounded-lg text-[#4B5563] hover:text-[#0E6B2B] hover:bg-[#E8F9E6] transition-colors cursor-pointer"
							>
								<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
									<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
									<path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
								</svg>
							</button>
							<button
								type="button"
								title="Hapus pengecualian"
								aria-label="Hapus Pengecualian"
								onclick={() => onDeleteException?.(item.id)}
								class="p-1.5 rounded-lg text-[#9CA3AF] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
							>
								<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
									<polyline points="3 6 5 6 21 6" />
									<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
								</svg>
							</button>
						</div>
					</div>
					<div class="text-xs font-inter text-[#6B7280]">
						{item.reason}
					</div>
				</div>
			{/each}
		</div>
	{:else}
		<p class="text-xs font-inter text-[#6B7280] py-1">
			Belum ada jadwal khusus atau hari libur yang ditetapkan.
		</p>
	{/if}

	<!-- Action Button -->
	<div>
		<button
			type="button"
			onclick={onAddException}
			class="px-4 py-2 text-xs sm:text-sm font-intel font-medium text-[#111111] bg-white border border-[#111111] rounded-xl hover:bg-[#F3F4F6] transition-colors cursor-pointer"
		>
			Tambah pengecualian
		</button>
	</div>

	<!-- Footnote -->
	<p class="text-[11px] font-inter text-[#6B7280]">
		Pengecualian menggantikan jadwal mingguan hanya pada tanggal tersebut.
	</p>
</div>
