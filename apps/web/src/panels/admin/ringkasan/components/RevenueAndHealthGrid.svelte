<script lang="ts">
	import type { AdminOverviewHealthStats, AdminOverviewRevenueStats } from '../ringkasan.types';
	import { formatIdr, formatSyncTime } from '../ringkasan-api.service';

	interface Props {
		revenue: AdminOverviewRevenueStats | null;
		health: AdminOverviewHealthStats | null;
		periodLabel?: string;
		loading?: boolean;
		onOpenBillingTab?: () => void;
		onOpenLogTab?: () => void;
	}

	let {
		revenue,
		health,
		periodLabel = 'Hari Ini',
		loading = false,
		onOpenBillingTab,
		onOpenLogTab
	}: Props = $props();

	let subSharePct = $derived(
		revenue && revenue.grossIdr > 0
			? Math.round((revenue.subscriptionPaidIdr / revenue.grossIdr) * 100)
			: 0
	);
	let topupSharePct = $derived(
		revenue && revenue.grossIdr > 0 ? Math.max(0, 100 - subSharePct) : 0
	);

	function severityBadge(sev: string): string {
		if (sev === 'critical' || sev === 'fatal') return 'bg-red-100 text-red-700 border-red-200';
		if (sev === 'high' || sev === 'error') return 'bg-rose-50 text-rose-700 border-rose-200';
		if (sev === 'medium' || sev === 'warn') return 'bg-amber-50 text-amber-800 border-amber-200';
		return 'bg-neutral-100 text-neutral-700 border-neutral-200';
	}
</script>

<section aria-label="Pendapatan Midtrans dan Kesehatan Sistem" class="grid grid-cols-1 lg:grid-cols-2 gap-6">
	<!-- Kiri: Pendapatan Midtrans -->
	<div class="bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-4 flex flex-col justify-between">
		<div class="space-y-4">
			<div class="flex items-start justify-between gap-3">
				<div>
					<h2 class="text-sm font-intel font-semibold text-[#111111]">
						Pendapatan Midtrans ({periodLabel})
					</h2>
					<p class="text-xs font-inter text-[#6B7280] mt-0.5">
						Agregat transaksi lunas yang telah terverifikasi dari riwayat pembayaran.
					</p>
				</div>
				{#if onOpenBillingTab}
					<button
						type="button"
						onclick={onOpenBillingTab}
						class="inline-flex items-center gap-1 text-xs font-inter font-medium text-[#0E6B2B] hover:underline shrink-0 cursor-pointer"
					>
						<span>Kuota &amp; Paket</span>
						<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>
					</button>
				{/if}
			</div>

			{#if loading && !revenue}
				<div class="h-36 rounded-xl bg-neutral-100 animate-pulse"></div>
			{:else if revenue}
				<div class="group relative overflow-hidden rounded-xl bg-[#EAF9E8] border border-[#1ED10E]/30 p-4">
					<img
						src="/panel/admin-cards/revenue-midtrans.webp?v=overview2d"
						alt=""
						aria-hidden="true"
						loading="lazy"
						class="pointer-events-none select-none absolute inset-y-0 right-0 h-full w-auto max-w-[54%] object-cover object-right opacity-95 transition-transform duration-500 group-hover:scale-105"
						style="mask-image: linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.75) 26%, black 58%); -webkit-mask-image: linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.75) 26%, black 58%);"
					/>
					<div class="relative z-10 space-y-1 max-w-[66%]">
						<span class="text-xs font-inter font-medium text-[#0E6B2B]">Total Pendapatan Bruto</span>
						<div class="text-2xl sm:text-3xl font-intel font-semibold text-[#0E6B2B]">
							{formatIdr(revenue.grossIdr)}
						</div>
						<div class="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-inter text-[#374151] pt-1">
							<span><strong>{revenue.paidOrdersCount}</strong> transaksi lunas</span>
							<span class="text-[#9CA3AF]">·</span>
							<span class="text-[#4B5563]">{revenue.activeProSubscriptions} langganan Pro aktif</span>
						</div>
					</div>
				</div>

				<!-- Proporsi Langganan vs Top-Up -->
				<div class="space-y-2">
					<div class="flex items-center justify-between text-xs font-inter">
						<span class="text-[#4B5563]">Langganan Pro ({subSharePct}%)</span>
						<span class="font-medium text-[#111111]">{formatIdr(revenue.subscriptionPaidIdr)}</span>
					</div>
					<div class="flex items-center justify-between text-xs font-inter">
						<span class="text-[#4B5563]">Top-Up Kredit AI ({topupSharePct}%)</span>
						<span class="font-medium text-[#111111]">{formatIdr(revenue.topupPaidIdr)}</span>
					</div>
					<div class="w-full h-2.5 rounded-full bg-neutral-100 overflow-hidden flex">
						<div class="h-full bg-[#0E6B2B]" style="width: {subSharePct}%;"></div>
						<div class="h-full bg-[#1ED10E]" style="width: {topupSharePct}%;"></div>
					</div>
				</div>

				<!-- Status Order -->
				<div class="grid grid-cols-3 gap-2.5 pt-2 border-t border-[#F3F4F6] text-center">
					<div class="rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] p-2.5">
						<div class="text-lg font-intel font-semibold text-[#0E6B2B]">{revenue.paidOrdersCount}</div>
						<div class="text-[11px] font-inter text-[#6B7280]">Lunas</div>
					</div>
					<div class="rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] p-2.5">
						<div class="text-lg font-intel font-semibold text-amber-700">{revenue.pendingOrdersCount}</div>
						<div class="text-[11px] font-inter text-[#6B7280]">Pending</div>
					</div>
					<div class="rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] p-2.5">
						<div class="text-lg font-intel font-semibold text-red-600">{revenue.failedOrdersCount}</div>
						<div class="text-[11px] font-inter text-[#6B7280]">Gagal / Expire</div>
					</div>
				</div>
			{/if}
		</div>
	</div>

	<!-- Kanan: Sebaran Error 24 Jam & Open Alerts -->
	<div class="bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-4">
		<div class="flex items-start justify-between gap-3">
			<div>
				<h2 class="text-sm font-intel font-semibold text-[#111111]">
					Sebaran Error 24 Jam &amp; Alert Aktif
				</h2>
				<p class="text-xs font-inter text-[#6B7280] mt-0.5">
					Ringkasan kesehatan layanan 24 jam terakhir dan daftar insiden yang masih terbuka.
				</p>
			</div>
			{#if onOpenLogTab}
				<button
					type="button"
					onclick={onOpenLogTab}
					class="inline-flex items-center gap-1 text-xs font-inter font-medium text-[#0E6B2B] hover:underline shrink-0 cursor-pointer"
				>
					<span>Semua Log</span>
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>
				</button>
			{/if}
		</div>

		{#if loading && !health}
			<div class="h-36 rounded-xl bg-neutral-100 animate-pulse"></div>
		{:else if health}
			<!-- Komponen Error 24 Jam -->
			<div class="space-y-2">
				<div class="text-xs font-intel font-semibold text-[#374151]">Log Error / Warning per Komponen (24 Jam)</div>
				{#if health.errors24hByComponent.length === 0}
					<div class="rounded-xl bg-[#E8F9E6]/50 border border-[#1ED10E]/30 px-3.5 py-3 text-xs font-inter text-[#0E6B2B]">
						Tidak ada log error atau warning dalam 24 jam terakhir. Semua komponen berjalan bersih.
					</div>
				{:else}
					<div class="divide-y divide-[#F3F4F6] rounded-xl border border-[#E5E7EB] overflow-hidden">
						{#each health.errors24hByComponent.slice(0, 6) as row}
							<div class="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-inter bg-white hover:bg-[#FAFAFA]">
								<div class="flex items-center gap-2 min-w-0">
									<span class="px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase border {severityBadge(row.level)}">
										{row.level}
									</span>
									<span class="font-medium text-[#111111] truncate">{row.component}</span>
								</div>
								<div class="flex items-center gap-3 shrink-0">
									<span class="text-[11px] text-[#9CA3AF] hidden sm:inline">{formatSyncTime(row.lastOccurredAt)}</span>
									<span class="font-intel font-semibold text-[#111111]">{row.count}x</span>
								</div>
							</div>
						{/each}
					</div>
				{/if}
			</div>

			<!-- Open Alerts Terbaru -->
			<div class="space-y-2 pt-2 border-t border-[#F3F4F6]">
				<div class="flex items-center justify-between">
					<span class="text-xs font-intel font-semibold text-[#374151]">Alert Terbuka Terbaru</span>
					<span class="text-[11px] font-inter text-[#6B7280]">{health.openAlertsCount} open</span>
				</div>
				{#if health.recentOpenAlerts.length === 0}
					<div class="rounded-xl bg-[#FAFAFA] border border-[#E5E7EB] px-3.5 py-3 text-xs font-inter text-[#6B7280]">
						Tidak ada alert terbuka saat ini.
					</div>
				{:else}
					<div class="space-y-2">
						{#each health.recentOpenAlerts as alert}
							<div class="rounded-xl border border-[#E5E7EB] p-3 bg-[#FAFAFA]/70 space-y-1">
								<div class="flex items-center justify-between gap-2">
									<div class="flex items-center gap-2 min-w-0">
										<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase border {severityBadge(alert.severity)}">
											{alert.severity}
										</span>
										<span class="text-xs font-inter font-semibold text-[#111111] truncate">{alert.title}</span>
									</div>
									<span class="text-[10px] font-inter text-[#9CA3AF] shrink-0">{formatSyncTime(alert.createdAt)}</span>
								</div>
								<p class="text-[11px] font-inter text-[#4B5563] line-clamp-2">{alert.description}</p>
							</div>
						{/each}
					</div>
				{/if}
			</div>
		{/if}
	</div>
</section>
