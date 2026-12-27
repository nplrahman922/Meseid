<script lang="ts">
	import type { RecentActivityItem } from '../beranda.types';

	interface Props {
		activities?: RecentActivityItem[];
		timezone?: string;
		loading?: boolean;
		onOpenTab?: (tabId: string) => void;
	}

	let {
		activities = [],
		timezone = 'Asia/Jakarta',
		loading = false,
		onOpenTab
	}: Props = $props();

	function formatTime(iso: string): string {
		if (!iso) return '';
		try {
			const dt = new Date(iso);
			return new Intl.DateTimeFormat('id-ID', {
				timeZone: timezone || 'Asia/Jakarta',
				day: 'numeric',
				month: 'short',
				hour: '2-digit',
				minute: '2-digit'
			}).format(dt);
		} catch {
			return iso.slice(0, 16);
		}
	}

	const TAB_LABELS: Record<string, string> = {
		keuangan: 'Keuangan',
		jadwal: 'Jadwal',
		kanal: 'Kanal',
		dokumen: 'Dokumen'
	};
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-4 flex flex-col justify-between">
	<div class="flex items-center justify-between">
		<h2 class="text-base font-inter font-semibold text-[#1F2421]">
			Aktivitas terbaru
		</h2>
		<span class="text-xs font-inter text-[#8A918C]">Lintas modul</span>
	</div>

	{#if loading && activities.length === 0}
		<div class="space-y-3">
			<div class="h-10 rounded-lg bg-[#F3F4F6] animate-pulse"></div>
			<div class="h-10 rounded-lg bg-[#F3F4F6] animate-pulse"></div>
			<div class="h-10 rounded-lg bg-[#F3F4F6] animate-pulse"></div>
		</div>
	{:else if activities.length === 0}
		<p class="text-xs font-inter text-[#6B7280] py-6">
			Belum ada aktivitas tercatat. Pesan masuk, transaksi keuangan, agenda, atau dokumen baru akan muncul otomatis di sini.
		</p>
	{:else}
		<div class="divide-y divide-[#ECECE6]">
			{#each activities as item (item.id)}
				<button
					type="button"
					onclick={() => onOpenTab?.(item.targetTab)}
					class="w-full text-left py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3 hover:bg-white rounded-lg px-2 -mx-2 transition-colors cursor-pointer"
				>
					<div class="space-y-0.5 min-w-0">
						<div class="text-xs sm:text-sm font-inter font-medium text-[#1F2421] truncate">
							{item.title}
						</div>
						<div class="text-xs font-inter text-[#6B726D]">
							{formatTime(item.timestamp)} · {item.channelOrSource} · {item.detail}
						</div>
					</div>
					<span class="inline-flex items-center gap-1 text-xs font-inter font-medium text-[#1D5E37] shrink-0 pt-0.5">
						<span>{TAB_LABELS[item.targetTab] || 'Buka'}</span>
						<svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<line x1="5" y1="12" x2="19" y2="12" />
							<polyline points="12 5 19 12 12 19" />
						</svg>
					</span>
				</button>
			{/each}
		</div>
	{/if}
</div>
