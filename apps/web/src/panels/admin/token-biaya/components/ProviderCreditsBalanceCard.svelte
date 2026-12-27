<script lang="ts">
	import type {
		AdminProviderCreditCard,
		AdminProviderCreditsResponse
	} from '../token-biaya.types';
	import { formatCompactNumber, formatIdr, formatUsd } from '../../ringkasan/ringkasan-api.service';

	interface Props {
		data: AdminProviderCreditsResponse | null;
		loading: boolean;
		error: string | null;
		onRefresh: () => void;
		onOpenProvidersTab?: () => void;
	}

	let { data, loading, error, onRefresh, onOpenProvidersTab }: Props = $props();

	function statusBadge(p: AdminProviderCreditCard): { text: string; cls: string } {
		if (p.creditStatus === 'live_balance') {
			return { text: 'Saldo Live API', cls: 'bg-[#E9EFEA] text-[#1B4332] border-[#D5E2D9]' };
		}
		if (p.creditStatus === 'free_tier') {
			return { text: 'Free Tier ($0)', cls: 'bg-sky-50 text-sky-700 border-sky-200' };
		}
		if (p.creditStatus === 'quota_only') {
			return { text: 'Kuota API Aktif', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
		}
		if (p.creditStatus === 'console_only') {
			return { text: 'Cek via Console', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
		}
		return { text: 'Gagal Cek', cls: 'bg-red-50 text-red-700 border-red-200' };
	}

	function formatCheckedTime(iso: string | undefined): string {
		if (!iso) return '-';
		try {
			return new Date(iso).toLocaleTimeString('id-ID', {
				hour: '2-digit',
				minute: '2-digit',
				second: '2-digit'
			});
		} catch {
			return iso;
		}
	}
</script>

<section class="rounded-2xl bg-white border border-[#E4E6E2] shadow-2xs overflow-hidden font-inter">
	<div class="px-5 py-4 border-b border-[#F4F5F3] flex flex-wrap items-center justify-between gap-3">
		<div>
			<div class="flex flex-wrap items-center gap-2">
				<h2 class="text-sm font-inter font-semibold text-[#1F2421]">
					Saldo Kredit Live per Provider AI
				</h2>
				{#if data}
					<span class="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#E9EFEA] text-[#1B4332] border border-[#D5E2D9]">
						Total Sisa Live: {formatUsd(data.totals.totalLiveBalanceUsd, 2)} ({formatIdr(data.totals.totalLiveBalanceUsd * data.fxRateIdr)})
					</span>
				{/if}
			</div>
			<p class="text-xs font-inter text-[#6B726D] mt-0.5">
				Ditarik langsung dari API billing resmi masing-masing provider (Vercel AI, OpenRouter, DeepSeek, Hugging Face, Alibaba DashScope/Qwen, Groq, Gemini).
			</p>
		</div>

		<div class="flex items-center gap-2">
			{#if data?.checkedAt}
				<span class="text-[11px] text-[#6B726D]">Dicek {formatCheckedTime(data.checkedAt)}</span>
			{/if}
			<button
				type="button"
				disabled={loading}
				onclick={onRefresh}
				class="inline-flex items-center gap-1.5 text-xs font-inter font-medium px-3 py-1.5 rounded-lg border border-[#D1D5DB] bg-white text-[#374151] hover:border-[#1B4332] hover:text-[#1B4332] disabled:opacity-50 transition cursor-pointer"
			>
				<svg class="w-3.5 h-3.5 shrink-0 {loading ? 'animate-spin text-[#1B4332]' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36" /><polyline points="21 3 21 9 15 9" /></svg>
				<span>{loading ? 'Mengecek...' : 'Cek Ulang Saldo'}</span>
			</button>
			{#if onOpenProvidersTab}
				<button
					type="button"
					onclick={onOpenProvidersTab}
					class="inline-flex items-center gap-1.5 text-xs font-inter font-medium px-3 py-1.5 rounded-lg bg-[#1B4332] text-white hover:bg-[#0B5723] transition cursor-pointer"
				>
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>
					<span>Kelola Provider</span>
				</button>
			{/if}
		</div>
	</div>

	<div class="p-5">
		{#if error}
			<div class="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 mb-3">
				{error}
			</div>
		{/if}

		{#if loading && !data}
			<div class="grid grid-cols-1 md:grid-cols-3 gap-3.5">
				{#each Array(3) as _}
					<div class="rounded-xl border border-[#E4E6E2] p-4 h-36 animate-pulse bg-[#F7F8F6]"></div>
				{/each}
			</div>
		{:else if !data || data.providers.length === 0}
			<p class="text-xs text-[#6B726D] text-center py-6">
				Belum ada provider AI yang dikonfigurasi.
			</p>
		{:else}
			<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
				{#each data.providers as item (item.id)}
					{@const badge = statusBadge(item)}
					<article class="rounded-xl border border-[#E4E6E2] bg-[#F7F8F6]/60 p-4 flex flex-col justify-between gap-3 hover:border-[#D5E2D9] transition">
						<div class="space-y-2">
							<div class="flex items-start justify-between gap-2">
								<div class="min-w-0">
									<p class="text-xs font-bold text-[#111827] truncate">{item.displayName}</p>
									<p class="text-[10px] font-mono text-[#6B726D]">
										{item.providerCode}{item.isBuiltInEnv ? ' · env' : ''}
									</p>
								</div>
								<span class="px-2 py-0.5 text-[10px] font-semibold rounded-full border shrink-0 {badge.cls}">
									{badge.text}
								</span>
							</div>

							{#if item.balanceUsd !== null}
								<div>
									<div class="text-xl font-inter font-semibold text-[#1F2421] tabular-nums">
										{item.currency === 'USD' ? formatUsd(item.balanceUsd, 4) : `${item.balanceUsd.toFixed(2)} ${item.currency}`}
									</div>
									<p class="text-[11px] text-[#4B5563]">
										{#if item.currency === 'USD'}
											Sisa ≈ <strong>{formatIdr(item.balanceUsd * data.fxRateIdr)}</strong>
										{/if}
										{#if item.totalUsedUsd !== null}
											· Terpakai di situs: <strong class="text-[#1B4332]">{formatUsd(item.totalUsedUsd, 4)}</strong>
										{/if}
									</p>
								</div>
							{:else}
								<div class="text-xs font-inter font-semibold text-[#374151]">
									Saldo tidak tersedia via API
								</div>
							{/if}

							{#if item.quotaHint}
								<p class="text-[11px] font-medium text-[#1B4332] bg-[#E9EFEA] border border-[#D5E2D9] rounded-lg px-2.5 py-1">
									{item.quotaHint}
								</p>
							{/if}

							<p class="text-[11px] text-[#6B726D] leading-relaxed">
								{item.note}
							</p>
						</div>

						<div class="relative z-10 pt-2.5 border-t border-[#E4E6E2] flex items-center justify-between gap-2 text-[10px] text-[#6B726D]">
							<span>
								Log Meseid 30h: <strong class="text-[#111827]">{item.localRequests30d} req</strong> · {formatCompactNumber(item.localTokens30d)} tok
							</span>
							{#if item.consoleUrl}
								<a
									href={item.consoleUrl}
									target="_blank"
									rel="noopener noreferrer"
									class="inline-flex items-center gap-1 font-medium text-[#1B4332] hover:underline shrink-0"
								>
									<span>Billing Console</span>
									<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>
								</a>
							{/if}
						</div>
					</article>
				{/each}
			</div>
		{/if}
	</div>
</section>
