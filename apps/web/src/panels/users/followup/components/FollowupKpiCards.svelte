<script lang="ts">
	import type { ProactiveFollowupStats } from '../followup.types';

	interface Props {
		stats: ProactiveFollowupStats;
	}

	let { stats }: Props = $props();
</script>

<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
	<div class="rounded-2xl bg-white border border-[#E5E5DF] p-4 space-y-1.5">
		<div class="text-xs font-inter font-medium text-[#6B726D]">Menunggu Izin Anda</div>
		<div class="flex items-center gap-2">
			<span class="text-xl font-inter font-semibold text-[#1F2421] tabular-nums">{stats.pendingApproval} prospek</span>
			{#if stats.pendingApproval > 0}
				<span class="w-2 h-2 rounded-full bg-[#D97706]"></span>
			{/if}
		</div>
		<div class="text-[11px] font-inter text-[#78807A]">
			{stats.pendingApproval > 0 ? 'Perlu tindakan segera' : 'Semua prospek sudah ditinjau'}
		</div>
	</div>

	<div class="rounded-2xl bg-white border border-[#E5E5DF] p-4 space-y-1.5">
		<div class="text-xs font-inter font-medium text-[#6B726D]">Terjadwal (3h / 1m / 1b)</div>
		<div class="flex items-center gap-2">
			<span class="text-xl font-inter font-semibold text-[#1F2421] tabular-nums">{stats.scheduled} prospek</span>
			{#if stats.scheduled > 0}
				<span class="w-2 h-2 rounded-full bg-[#1D5E37]"></span>
			{/if}
		</div>
		<div class="text-[11px] font-inter text-[#78807A]">Antrean otomatis sesuai jam buka</div>
	</div>

	<div class="rounded-2xl bg-white border border-[#E5E5DF] p-4 space-y-1.5">
		<div class="text-xs font-inter font-medium text-[#6B726D]">Terkirim Bulan Ini</div>
		<div class="text-xl font-inter font-semibold text-[#1F2421] tabular-nums">{stats.sentThisMonth} pesan</div>
		<div class="text-[11px] font-inter text-[#78807A]">
			Hari ini: {stats.sentToday} / {stats.dailySendLimit} batas harian
		</div>
	</div>

	<div class="rounded-2xl bg-white border border-[#E5E5DF] p-4 space-y-1.5">
		<div class="text-xs font-inter font-medium text-[#6B726D]">Berhasil Lanjut / Deal</div>
		<div class="text-xl font-inter font-semibold text-[#1F2421] tabular-nums">
			{stats.convertedCount} pelanggan ({stats.conversionRatePct}%)
		</div>
		<div class="text-[11px] font-inter text-[#78807A]">Konversi AI Follow-Up</div>
	</div>
</div>
