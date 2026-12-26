<script lang="ts">
	import type { WalletSnapshot } from '../langganan.types';

	interface Props {
		wallet?: WalletSnapshot | null;
	}

	let { wallet = null }: Props = $props();

	let meterPercent = $derived.by(() => {
		if (!wallet) return 0;
		if (wallet.proIsUnlimited && wallet.isPro) return 100;
		if (wallet.isPro) {
			const denom = Math.max(wallet.includedAllowanceUsd || 2, wallet.totalProCreditUsd || 2);
			return Math.min(100, Math.max(0, Math.round((wallet.totalProCreditUsd / denom) * 100)));
		}
		if (wallet.freeIsUnlimited) return 100;
		if (wallet.freeWeeklyLimitUsd <= 0) return 0;
		return Math.min(100, Math.max(0, Math.round((wallet.freeWeeklyRemainingUsd / wallet.freeWeeklyLimitUsd) * 100)));
	});

	let dailyPercent = $derived.by(() => {
		if (!wallet || wallet.freeDailyLimitUsd <= 0) return 0;
		return Math.min(100, Math.max(0, Math.round((wallet.freeDailyRemainingUsd / wallet.freeDailyLimitUsd) * 100)));
	});

	let dailyResetText = $derived.by(() => {
		if (!wallet?.dailyResetsAt) return '00:00';
		return new Date(wallet.dailyResetsAt).toLocaleTimeString('id-ID', {
			hour: '2-digit',
			minute: '2-digit'
		});
	});

	let freeResetText = $derived.by(() => {
		if (!wallet?.freeWeeklyResetsAt) return 'Senin 00:00';
		return new Date(wallet.freeWeeklyResetsAt).toLocaleString('id-ID', {
			weekday: 'short',
			day: 'numeric',
			month: 'short',
			hour: '2-digit',
			minute: '2-digit'
		});
	});

	let proResetText = $derived.by(() => {
		if (!wallet?.includedResetsAt) return 'tiap siklus 30 hari';
		return new Date(wallet.includedResetsAt).toLocaleDateString('id-ID', {
			day: 'numeric',
			month: 'short',
			year: 'numeric'
		});
	});
</script>

<div class="bg-white rounded-2xl border border-[#E5E7EB] p-6 space-y-5 flex flex-col justify-between h-full">
	<div class="space-y-4">
		<div class="flex items-start justify-between gap-2">
			<div>
				<span class="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">Ringkasan Dompet AI</span>
				<h2 class="text-base font-semibold text-[#111111] mt-0.5">
					{#if wallet?.isPro && wallet?.proIsUnlimited}
						Status Akses AI Pro
					{:else if wallet?.isPro}
						Kredit &amp; Kuota AI Pro
					{:else}
						Kuota AI Akun Gratis
					{/if}
				</h2>
			</div>
			{#if wallet?.isPro && wallet?.proIsUnlimited}
				<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] whitespace-nowrap">
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
						<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
					</svg>
					<span>Pro Unlimited</span>
				</span>
			{:else if wallet?.isPro}
				<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap {wallet.creditExhausted ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-[#F0FDF4] text-[#16A34A] border border-[#DCFCE7]'}">
					<span class="w-1.5 h-1.5 rounded-full {wallet.creditExhausted ? 'bg-amber-500' : 'bg-[#16A34A]'}"></span>
					{wallet.creditExhausted ? 'Mode Hemat ($0.00)' : 'Pro Saldo'}
				</span>
			{:else if wallet?.freeIsUnlimited}
				<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] whitespace-nowrap">
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
						<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
					</svg>
					<span>Promo Unlimited</span>
				</span>
			{:else}
				<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium {meterPercent <= 0 || dailyPercent <= 0 ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-[#F0FDF4] text-[#16A34A] border border-[#DCFCE7]'}">
					{meterPercent}% minggu ini
				</span>
			{/if}
		</div>

		{#if !wallet}
			<p class="text-xs text-[#6B7280] font-mono">Memuat dompet kredit...</p>
		{:else if wallet.isPro && wallet.proIsUnlimited}
			<div class="space-y-3">
				<div class="flex flex-wrap items-baseline justify-between gap-2">
					<div class="text-3xl sm:text-4xl font-intel font-normal text-[#111111]">Unlimited</div>
					<div class="text-xs font-mono text-[#6B7280]">Akun Khusus Owner Platform</div>
				</div>
				<div class="w-full h-2.5 bg-[#E5E7EB] rounded-full overflow-hidden">
					<div class="h-full bg-[#16A34A] rounded-full w-full"></div>
				</div>
				<p class="text-xs text-[#6B7280]">
					Pemakaian token &amp; biaya AI tetap tercatat otomatis untuk pantauan konsumsi harian Anda tanpa memotong saldo.
				</p>
				<div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
					<div class="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
						<div class="text-[10px] font-semibold uppercase tracking-wide text-[#6B7280]">Dipakai Hari Ini</div>
						<div class="text-xs font-mono font-semibold text-[#111111] mt-1">${wallet.dailySpentUsd.toFixed(4)}</div>
						<div class="text-[11px] text-[#6B7280] mt-0.5">Reset {dailyResetText} lokal</div>
					</div>
					<div class="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
						<div class="text-[10px] font-semibold uppercase tracking-wide text-[#6B7280]">Gratis Mingguan</div>
						<div class="text-xs font-mono font-semibold text-[#111111] mt-1">${wallet.freeWeeklyLimitUsd.toFixed(4)} / mgg</div>
						<div class="text-[11px] text-[#6B7280] mt-0.5">Cadangan nonaktif</div>
					</div>
					<div class="rounded-xl border border-[#DCFCE7] bg-[#F0FDF4] p-3">
						<div class="text-[10px] font-semibold uppercase tracking-wide text-[#166534]">Mode Akses</div>
						<div class="text-xs font-mono font-semibold text-[#166534] mt-1">Tanpa Batas</div>
						<div class="text-[11px] text-[#15803D] mt-0.5">AI Pro, Struk &amp; Pembukuan penuh</div>
					</div>
				</div>
			</div>
		{:else if wallet.isPro}
			<div class="space-y-3">
				<div class="flex flex-wrap items-baseline justify-between gap-2">
					<div class="text-3xl sm:text-4xl font-intel font-normal text-[#111111] tracking-tight">${wallet.totalProCreditUsd.toFixed(4)}</div>
					<div class="text-xs font-mono text-[#6B7280]">
						Bulanan ${wallet.includedBalanceUsd.toFixed(4)} · Top-Up ${wallet.topupActiveUsd.toFixed(4)}
					</div>
				</div>
				<div class="w-full h-2.5 bg-[#E5E7EB] rounded-full overflow-hidden">
					<div
						class="h-full {wallet.creditExhausted ? 'bg-amber-500' : 'bg-[#22C55E]'} rounded-full transition-all duration-300"
						style="width: {meterPercent}%"
					></div>
				</div>
				<p class="text-xs text-[#6B7280]">
					Jatah bulanan ($2.00) diperbarui otomatis pada <strong class="text-[#111111]">{proResetText}</strong>.
				</p>
				<div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-0.5">
					<div class="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
						<div class="text-[10px] font-semibold uppercase tracking-wide text-[#6B7280]">Pemakaian Harian</div>
						<div class="text-xs font-mono font-semibold text-[#111111] mt-1">${wallet.dailySpentUsd.toFixed(4)}</div>
						<div class="text-[11px] text-[#6B7280] mt-0.5">Reset {dailyResetText} lokal</div>
					</div>
					<div class="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
						<div class="text-[10px] font-semibold uppercase tracking-wide text-[#6B7280]">Gratis Mingguan</div>
						<div class="text-xs font-mono font-semibold text-[#111111] mt-1">${wallet.freeWeeklyRemainingUsd.toFixed(4)}</div>
						<div class="text-[11px] text-[#6B7280] mt-0.5">Cadangan · Senin 00:00</div>
					</div>
					<div class="rounded-xl border border-[#DCFCE7] bg-[#F0FDF4] p-3">
						<div class="text-[10px] font-semibold uppercase tracking-wide text-[#166534]">Mode Hemat</div>
						<div class="text-xs font-mono font-semibold text-[#166534] mt-1">Nemotron Free</div>
						<div class="text-[11px] text-[#15803D] mt-0.5">$0 · Pembukuan tetap aktif</div>
					</div>
				</div>
			</div>
		{:else}
			<div class="space-y-3">
				<div class="flex flex-wrap items-baseline justify-between gap-2">
					{#if wallet.freeIsUnlimited}
						<div class="text-2xl sm:text-3xl font-intel font-normal text-[#15803D]">Unlimited (Promo)</div>
						<div class="text-xs font-mono text-[#6B7280]">Hari ini ${wallet.dailySpentUsd.toFixed(4)} · Minggu ini ${wallet.freeWeeklySpentUsd.toFixed(4)}</div>
					{:else}
						<div class="text-3xl sm:text-4xl font-intel font-normal text-[#111111]">
							${wallet.freeWeeklyRemainingUsd.toFixed(4)} <span class="text-sm font-mono text-[#6B7280]">/ ${wallet.freeWeeklyLimitUsd.toFixed(4)}</span>
						</div>
						<div class="text-xs font-mono text-[#6B7280]">Kuota mingguan</div>
					{/if}
				</div>
				<div class="w-full h-2.5 bg-[#E5E7EB] rounded-full overflow-hidden">
					<div class="h-full bg-[#22C55E] rounded-full transition-all duration-300" style="width: {meterPercent}%"></div>
				</div>
				<div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-0.5">
					<div class="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
						<div class="text-[10px] font-semibold uppercase tracking-wide text-[#6B7280]">Kuota Harian</div>
						<div class="text-xs font-mono font-semibold text-[#111111] mt-1">
							${wallet.freeDailyRemainingUsd.toFixed(4)} / ${wallet.freeDailyLimitUsd.toFixed(4)}
						</div>
						<div class="text-[11px] text-[#6B7280] mt-0.5">Reset {dailyResetText}</div>
					</div>
					<div class="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
						<div class="text-[10px] font-semibold uppercase tracking-wide text-[#6B7280]">Kuota Mingguan</div>
						<div class="text-xs font-mono font-semibold text-[#111111] mt-1">${wallet.freeWeeklyRemainingUsd.toFixed(4)} tersisa</div>
						<div class="text-[11px] text-[#6B7280] mt-0.5">Reset {freeResetText}</div>
					</div>
					<div class="rounded-xl border border-[#DCFCE7] bg-[#F0FDF4] p-3">
						<div class="text-[10px] font-semibold uppercase tracking-wide text-[#166534]">AI Dasar</div>
						<div class="text-xs font-mono font-semibold text-[#166534] mt-1">Nemotron Free</div>
						<div class="text-[11px] text-[#15803D] mt-0.5">Gratis ($0)</div>
					</div>
				</div>
			</div>
		{/if}
	</div>

	<div class="bg-[#F0FDF4] border border-[#DCFCE7] rounded-xl p-3.5 text-xs text-[#166534] leading-relaxed">
		{#if wallet?.isPro && wallet?.proIsUnlimited}
			Akun Pro Unlimited aktif. Semua model AI premium dan fitur bisnis berjalan tanpa pemotongan saldo.
		{:else if wallet?.isPro}
			Kredit hanya terpakai sesuai aktivitas AI pada pesan dan dokumen. Jika saldo habis, asisten dasar, Pembukuan &amp; Dokumen Pro tetap berjalan normal.
		{:else}
			Kuota harian &amp; mingguan diperbarui otomatis. Upgrade ke Pro di bawah untuk membuka Pembukuan otomatis, Dokumen PDF/Excel, Voice Note &amp; model AI premium.
		{/if}
	</div>
</div>
