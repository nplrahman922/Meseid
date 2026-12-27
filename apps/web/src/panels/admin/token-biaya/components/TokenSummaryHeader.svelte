<script lang="ts">
	import type {
		AdminTokenAnalyticsPeriodKey,
		AdminTokenBillingFilter,
		AdminTokenFeatureFilter,
		AdminTokenFxMeta
	} from '../token-biaya.types';
	import { formatIdr, formatSyncTime } from '../../ringkasan/ringkasan-api.service';

	interface Props {
		period: AdminTokenAnalyticsPeriodKey;
		periodLabel?: string;
		fromDate: string;
		toDate: string;
		feature: AdminTokenFeatureFilter;
		billingMode: AdminTokenBillingFilter;
		fx: AdminTokenFxMeta | null;
		generatedAt?: string | null;
		loading?: boolean;
		onSelectPeriod: (period: AdminTokenAnalyticsPeriodKey) => void;
		onApplyCustomRange: (from: string, to: string) => void;
		onChangeFeature: (feature: AdminTokenFeatureFilter) => void;
		onChangeBillingMode: (mode: AdminTokenBillingFilter) => void;
		onRefresh: () => void;
	}

	let {
		period,
		periodLabel = '30 Hari Terakhir',
		fromDate,
		toDate,
		feature,
		billingMode,
		fx,
		generatedAt = null,
		loading = false,
		onSelectPeriod,
		onApplyCustomRange,
		onChangeFeature,
		onChangeBillingMode,
		onRefresh
	}: Props = $props();

	let draftFrom = $state('');
	let draftTo = $state('');

	$effect(() => {
		draftFrom = fromDate;
		draftTo = toDate;
	});

	const periodOptions: Array<{ key: AdminTokenAnalyticsPeriodKey; label: string }> = [
		{ key: 'today', label: 'Hari Ini' },
		{ key: '7d', label: '7 Hari' },
		{ key: '30d', label: '30 Hari' },
		{ key: 'month', label: 'Bulan Ini' },
		{ key: 'custom', label: 'Kustom' }
	];

	function handleCustomSubmit(e: SubmitEvent) {
		e.preventDefault();
		if (draftFrom && draftTo) {
			onApplyCustomRange(draftFrom, draftTo);
		}
	}
</script>

<header class="w-full space-y-4">
	<div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
		<div class="space-y-1.5">
			<div class="flex flex-wrap items-center gap-2">
				<h1 class="text-2xl sm:text-3xl font-inter font-normal text-[#1F2421] tabular-nums tracking-wide">
					Token & Biaya AI
				</h1>
				<span
					class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E9EFEA] text-[#1B4332] text-[11px] font-inter font-medium border border-[#1B4332]/30"
				>
					<span class="w-1.5 h-1.5 rounded-full bg-[#1B4332]"></span>
					<span>Zero-Knowledge · Telemetri Biaya</span>
				</span>
			</div>
			<p class="text-sm font-inter text-[#4B5563]">
				Analitik konsumsi token, biaya modal provider vs tertagih, rekonsiliasi margin & subsidi dompet, serta performa latensi model AI.
			</p>
			<div class="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] font-inter">
				<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#E4E6E2] text-[#374151]">
					<svg class="w-3.5 h-3.5 text-[#1B4332] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
					<span class="text-[#6B726D]">Periode:</span>
					<strong class="font-medium text-[#1F2421]">{periodLabel}</strong>
				</span>
				<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F7FDF6] border border-[#D5E2D9] text-[#1B4332]">
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="1" x2="12" y2="23" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
					<span>Kurs FX:</span>
					<strong class="font-semibold">{fx ? formatIdr(fx.rateIdr) : '—'}/USD</strong>
				</span>
				<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#E4E6E2] text-[#6B726D]">
					<svg class="w-3.5 h-3.5 text-[#1B4332] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
					<span>Diperbarui:</span>
					<strong class="font-medium text-[#374151]">{formatSyncTime(generatedAt)}</strong>
				</span>
			</div>
		</div>

		<button
			type="button"
			disabled={loading}
			onclick={onRefresh}
			title="Muat ulang data"
			aria-label="Muat ulang data"
			class="self-start lg:self-auto p-2 text-[#4B5563] bg-white border border-[#E4E6E2] rounded-xl hover:bg-[#F7F8F6] hover:text-[#1F2421] transition-colors cursor-pointer disabled:opacity-50 shrink-0"
		>
			<svg class="w-4 h-4 {loading ? 'animate-spin text-[#1B4332]' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M21 12a9 9 0 1 1-2.64-6.36" />
				<polyline points="21 3 21 9 15 9" />
			</svg>
		</button>
	</div>

	<!-- Filter Bar -->
	<div class="rounded-2xl bg-white border border-[#E4E6E2] p-3.5 shadow-2xs space-y-3">
		<div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
			<div
				role="group"
				aria-label="Filter periode token dan biaya"
				class="inline-flex flex-wrap items-center p-1 rounded-xl bg-[#F7F8F6] border border-[#E4E6E2]"
			>
				{#each periodOptions as opt}
					<button
						type="button"
						disabled={loading}
						onclick={() => onSelectPeriod(opt.key)}
						class="px-3 py-1.5 text-xs font-inter rounded-lg transition-colors cursor-pointer disabled:opacity-60 {period ===
						opt.key
							? 'bg-[#1B4332] text-white font-medium shadow-2xs'
							: 'text-[#4B5563] hover:bg-[#F4F5F3]'}"
					>
						{opt.label}
					</button>
				{/each}
			</div>

			<div class="flex flex-wrap items-center gap-2.5">
				<select
					aria-label="Filter fitur AI"
					value={feature}
					disabled={loading}
					onchange={(e) => onChangeFeature(e.currentTarget.value as AdminTokenFeatureFilter)}
					class="px-3 py-1.5 text-xs font-inter text-[#1F2421] bg-[#F7F8F6] border border-[#E4E6E2] rounded-xl focus:outline-none focus:border-[#1B4332] cursor-pointer"
				>
					<option value="all">Fitur: Semua</option>
					<option value="chat">Chat Utama</option>
					<option value="guardrail">Guardrail</option>
					<option value="behavior">Behavior / Profil</option>
					<option value="ocr">OCR Dokumen</option>
					<option value="report">Laporan</option>
					<option value="audio">Audio</option>
					<option value="moderation">Moderasi</option>
					<option value="simulate">Simulasi</option>
					<option value="translate">Terjemahan</option>
				</select>

				<select
					aria-label="Filter mode billing"
					value={billingMode}
					disabled={loading}
					onchange={(e) => onChangeBillingMode(e.currentTarget.value as AdminTokenBillingFilter)}
					class="px-3 py-1.5 text-xs font-inter text-[#1F2421] bg-[#F7F8F6] border border-[#E4E6E2] rounded-xl focus:outline-none focus:border-[#1B4332] cursor-pointer"
				>
					<option value="all">Billing: Semua Mode</option>
					<option value="pro_wallet">Pro Saldo (Wallet)</option>
					<option value="pro_unlimited">Pro Unlimited</option>
					<option value="free">Gratis / Promo Free</option>
				</select>
			</div>
		</div>

		{#if period === 'custom'}
			<form
				onsubmit={handleCustomSubmit}
				class="flex flex-wrap items-center gap-2.5 pt-2.5 border-t border-[#F4F5F3] text-xs font-inter"
			>
				<span class="text-[#6B726D]">Rentang Tanggal (WIB):</span>
				<input
					type="date"
					bind:value={draftFrom}
					required
					class="px-2.5 py-1.5 rounded-lg border border-[#E4E6E2] bg-[#F7F8F6] text-[#1F2421]"
				/>
				<span class="text-[#8A918C]">s/d</span>
				<input
					type="date"
					bind:value={draftTo}
					required
					class="px-2.5 py-1.5 rounded-lg border border-[#E4E6E2] bg-[#F7F8F6] text-[#1F2421]"
				/>
				<button
					type="submit"
					disabled={loading}
					class="px-3 py-1.5 rounded-lg bg-[#1B4332] hover:bg-[#143326] text-white font-medium cursor-pointer disabled:opacity-50"
				>
					Terapkan Rentang
				</button>
			</form>
		{/if}
	</div>

	<div class="w-full h-px bg-[#ECEEEB]"></div>
</header>
