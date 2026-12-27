<script lang="ts">
	import type { ActionQueueSummary } from '../beranda.types';

	interface Props {
		queue: ActionQueueSummary | null;
		disconnectedChannelsCount?: number;
		onOpenTab?: (tabId: string) => void;
	}

	let {
		queue,
		disconnectedChannelsCount = 0,
		onOpenTab
	}: Props = $props();

	const pendingBookings = $derived(queue?.pendingBookingsCount ?? 0);
	const unresolvedKb = $derived(queue?.unresolvedKbCount ?? 0);
	const moderationToday = $derived(queue?.todayModerationCount ?? 0);
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-4">
	<h2 class="text-base font-inter font-semibold text-[#1F2421]">
		Perlu tindak lanjut
	</h2>

	<div class="space-y-2.5 text-xs font-inter">
		<div class="p-3 rounded-xl border flex items-center justify-between gap-2 {pendingBookings > 0 ? 'bg-amber-50 border-amber-200' : 'bg-white border-[#E5E5DF]'}">
			<div>
				<div class="font-medium {pendingBookings > 0 ? 'text-amber-900' : 'text-[#1F2421]'}">
					{pendingBookings} pengajuan reservasi pending
				</div>
				<div class="mt-0.5 {pendingBookings > 0 ? 'text-amber-700' : 'text-[#6B726D]'}">
					{pendingBookings > 0 ? 'Menunggu persetujuan owner di antrean Jadwal' : 'Antrean reservasi pelanggan bersih'}
				</div>
			</div>
			<button
				type="button"
				onclick={() => onOpenTab?.('jadwal')}
				class="px-2.5 py-1.5 bg-white border border-[#E5E5DF] rounded-lg font-medium text-[#1F2421] hover:bg-[#F3F3EE] cursor-pointer shrink-0"
			>
				Cek
			</button>
		</div>

		<div class="p-3 rounded-xl border flex items-center justify-between gap-2 {unresolvedKb > 0 ? 'bg-amber-50 border-amber-200' : 'bg-white border-[#E5E5DF]'}">
			<div>
				<div class="font-medium {unresolvedKb > 0 ? 'text-amber-900' : 'text-[#1F2421]'}">
					{unresolvedKb} pertanyaan belum terjawab
				</div>
				<div class="mt-0.5 {unresolvedKb > 0 ? 'text-amber-700' : 'text-[#6B726D]'}">
					{unresolvedKb > 0 ? 'Perlu dilengkapi di Knowledge Base' : 'Knowledge Base sudah mencakup pertanyaan'}
				</div>
			</div>
			<button
				type="button"
				onclick={() => onOpenTab?.('knowledge-base')}
				class="px-2.5 py-1.5 bg-white border border-[#E5E5DF] rounded-lg font-medium text-[#1F2421] hover:bg-[#F3F3EE] cursor-pointer shrink-0"
			>
				Isi KB
			</button>
		</div>

		{#if moderationToday > 0 || disconnectedChannelsCount > 0}
			<div class="p-3 rounded-xl bg-[#FEF2F2] border border-[#FCA5A5] flex items-center justify-between gap-2">
				<div>
					<div class="font-medium text-[#991B1B]">
						{#if disconnectedChannelsCount > 0}
							{disconnectedChannelsCount} kanal terputus
						{:else}
							{moderationToday} pelanggaran moderasi hari ini
						{/if}
					</div>
					<div class="text-[#B91C1C] mt-0.5">
						{#if disconnectedChannelsCount > 0}
							Periksa koneksi WhatsApp/Telegram di menu Kanal
						{:else}
							Dicegat otomatis oleh sistem moderasi
						{/if}
					</div>
				</div>
				<button
					type="button"
					onclick={() => onOpenTab?.('kanal')}
					class="px-2.5 py-1.5 bg-white border border-[#FCA5A5] rounded-lg font-medium text-[#991B1B] hover:bg-red-50 cursor-pointer shrink-0"
				>
					Kanal
				</button>
			</div>
		{/if}
	</div>
</div>
