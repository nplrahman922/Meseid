<script lang="ts">
	import type { AdminGoogleConnectionStatus, AdminOwnerListItem } from '../daftar-owner.types';
	import { formatShortDate, getPlanBadgeMeta } from '../daftar-owner-api.service';
	import { formatCompactNumber, formatIdr, formatUsd } from '../../ringkasan/ringkasan-api.service';

	interface Props {
		items: AdminOwnerListItem[];
		fxRateIdr: number;
		page: number;
		limit: number;
		total: number;
		totalPages: number;
		loading?: boolean;
		selectedOwnerId?: string | null;
		onSelectOwner: (ownerId: string) => void;
		onChangePage: (page: number) => void;
	}

	let {
		items,
		fxRateIdr,
		page,
		limit,
		total,
		totalPages,
		loading = false,
		selectedOwnerId = null,
		onSelectOwner,
		onChangePage
	}: Props = $props();

	let rangeStart = $derived(total === 0 ? 0 : (page - 1) * limit + 1);
	let rangeEnd = $derived(Math.min(page * limit, total));

	function googleDotMeta(status: AdminGoogleConnectionStatus): {
		label: string;
		dotClass: string;
		textClass: string;
	} {
		switch (status) {
			case 'connected':
				return { label: 'Google Terhubung', dotClass: 'bg-[#1B4332]', textClass: 'text-[#1B4332]' };
			case 'revoked':
				return { label: 'Google Dicabut', dotClass: 'bg-amber-500', textClass: 'text-amber-700' };
			case 'error':
				return { label: 'Google Error', dotClass: 'bg-red-500', textClass: 'text-red-700' };
			default:
				return { label: 'Google Belum', dotClass: 'bg-[#D1D5DB]', textClass: 'text-[#6B726D]' };
		}
	}
</script>

<section class="rounded-2xl bg-white border border-[#E4E6E2] shadow-2xs overflow-hidden">
	<div class="overflow-x-auto">
		<table class="w-full text-left border-collapse min-w-[860px]">
			<thead>
				<tr class="border-b border-[#E4E6E2] bg-[#F7F8F6] text-[11px] uppercase tracking-wider font-inter text-[#6B726D]">
					<th class="py-3 px-4 font-medium">Bisnis & Akun</th>
					<th class="py-3 px-3 font-medium">Status</th>
					<th class="py-3 px-3 font-medium">Paket & Mode</th>
					<th class="py-3 px-3 font-medium">Kanal & Google</th>
					<th class="py-3 px-3 font-medium text-right">Saldo Kredit AI</th>
					<th class="py-3 px-3 font-medium text-right">AI (30 Hari)</th>
					<th class="py-3 px-4 font-medium text-right">Aksi</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-[#F4F5F3] text-xs font-inter">
				{#if loading && items.length === 0}
					{#each Array(4) as _}
						<tr class="animate-pulse">
							<td class="py-4 px-4"><div class="h-4 w-44 bg-[#F4F5F3] rounded"></div></td>
							<td class="py-4 px-3"><div class="h-4 w-16 bg-[#F4F5F3] rounded-full"></div></td>
							<td class="py-4 px-3"><div class="h-4 w-24 bg-[#F4F5F3] rounded-full"></div></td>
							<td class="py-4 px-3"><div class="h-4 w-28 bg-[#F4F5F3] rounded"></div></td>
							<td class="py-4 px-3"><div class="h-4 w-20 bg-[#F4F5F3] rounded ml-auto"></div></td>
							<td class="py-4 px-3"><div class="h-4 w-20 bg-[#F4F5F3] rounded ml-auto"></div></td>
							<td class="py-4 px-4"><div class="h-7 w-16 bg-[#F4F5F3] rounded-lg ml-auto"></div></td>
						</tr>
					{/each}
				{:else if items.length === 0}
					<tr>
						<td colspan="7" class="py-12 px-4 text-center text-sm text-[#6B726D]">
							Tidak ada tenant owner yang cocok dengan kriteria pencarian saat ini.
						</td>
					</tr>
				{:else}
					{#each items as item (item.ownerId)}
						{@const planBadge = getPlanBadgeMeta(item.planTier)}
						{@const gMeta = googleDotMeta(item.googleStatus)}
						{@const isSelected = selectedOwnerId === item.ownerId}
						<tr
							class="transition-colors {isSelected ? 'bg-[#E9EFEA]/45' : 'hover:bg-[#F7F8F6]'}"
						>
							<td class="py-3.5 px-4 align-top">
								<div class="font-medium text-sm text-[#1F2421] leading-snug">
									{item.businessName}
								</div>
								<div class="text-xs text-[#4B5563] mt-0.5">{item.email}</div>
								<div class="flex flex-wrap items-center gap-1.5 mt-1.5 text-[11px] text-[#6B726D]">
									<span class="px-1.5 py-0.5 rounded bg-[#F4F5F3] text-[#4B5563]">
										{item.businessType}
									</span>
									<span>·</span>
									<span>{item.timezone}</span>
									<span>·</span>
									<span>Gabung {formatShortDate(item.createdAt)}</span>
									{#if item.onboardingCompleted}
										<span class="px-1.5 py-0.5 rounded bg-[#E9EFEA] text-[#1B4332] font-medium">
											Onboarding OK
										</span>
									{:else}
										<span class="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 font-medium">
											Belum Onboarding
										</span>
									{/if}
								</div>
							</td>

							<td class="py-3.5 px-3 align-top">
								{#if item.status === 'suspended'}
									<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-red-50 text-red-700 border border-red-200">
										<span class="w-1.5 h-1.5 rounded-full bg-red-500"></span>
										Ditangguhkan
									</span>
									{#if item.suspendedReason}
										<p class="text-[11px] text-red-600 mt-1 max-w-[140px] truncate" title={item.suspendedReason}>
											{item.suspendedReason}
										</p>
									{/if}
								{:else}
									<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#E9EFEA] text-[#1B4332] border border-[#1B4332]/30">
										<span class="w-1.5 h-1.5 rounded-full bg-[#1B4332]"></span>
										Aktif
									</span>
								{/if}
							</td>

							<td class="py-3.5 px-3 align-top">
								<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border {planBadge.classes}">
									{planBadge.label}
								</span>
								{#if item.subscriptionEndsAt && item.planTier !== 'free'}
									<div class="text-[11px] text-[#6B726D] mt-1">
										s/d {formatShortDate(item.subscriptionEndsAt)}
									</div>
								{:else}
									<div class="text-[11px] text-[#8A918C] mt-1">
										{item.planName}
									</div>
								{/if}
							</td>

							<td class="py-3.5 px-3 align-top space-y-1">
								<div class="flex items-center gap-2 text-[11px] text-[#374151]">
									<span class="inline-flex items-center gap-1">
										<span class="w-1.5 h-1.5 rounded-full {item.whatsappConnected > 0 ? 'bg-[#1B4332]' : 'bg-[#D1D5DB]'}"></span>
										WA {item.whatsappConnected}/{item.whatsappTotal}
									</span>
									<span class="text-[#D1D5DB]">|</span>
									<span class="inline-flex items-center gap-1">
										<span class="w-1.5 h-1.5 rounded-full {item.telegramConnected > 0 ? 'bg-[#1B4332]' : 'bg-[#D1D5DB]'}"></span>
										TG {item.telegramConnected}/{item.telegramTotal}
									</span>
								</div>
								<div class="inline-flex items-center gap-1.5 text-[11px] {gMeta.textClass}">
									<span class="w-1.5 h-1.5 rounded-full {gMeta.dotClass}"></span>
									<span>{gMeta.label}</span>
								</div>
							</td>

							<td class="py-3.5 px-3 align-top text-right">
								<div class="font-medium text-[#1F2421]">
									{formatUsd(item.totalCreditUsd, 4)}
								</div>
								<div class="text-[11px] text-[#6B726D]">
									≈ {formatIdr(item.totalCreditUsd * fxRateIdr)}
								</div>
								{#if item.topupBalanceUsd > 0}
									<div class="text-[10px] text-[#1B4332] mt-0.5">
										Top-up {formatUsd(item.topupBalanceUsd, 2)}
									</div>
								{/if}
							</td>

							<td class="py-3.5 px-3 align-top text-right">
								<div class="font-medium text-[#1F2421]">
									{item.aiRequests30d.toLocaleString('id-ID')} req
								</div>
								<div class="text-[11px] text-[#6B726D]">
									{formatCompactNumber(item.aiTokens30d)} token
								</div>
							</td>

							<td class="py-3.5 px-4 align-top text-right">
								<button
									type="button"
									onclick={() => onSelectOwner(item.ownerId)}
									class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-inter font-medium border transition-colors cursor-pointer {isSelected
										? 'bg-[#1B4332] text-white border-[#1B4332]'
										: 'bg-white text-[#1B4332] border-[#D5E2D9] hover:bg-[#E9EFEA]'}"
								>
									<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
									<span>Detail</span>
								</button>
							</td>
						</tr>
					{/each}
				{/if}
			</tbody>
		</table>
	</div>

	<footer class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-t border-[#E4E6E2] bg-[#F7F8F6] text-xs font-inter text-[#4B5563]">
		<div>
			Menampilkan <strong class="text-[#1F2421]">{rangeStart}–{rangeEnd}</strong> dari
			<strong class="text-[#1F2421]">{total.toLocaleString('id-ID')}</strong> owner
		</div>

		<div class="flex items-center gap-2">
			<button
				type="button"
				disabled={loading || page <= 1}
				onclick={() => onChangePage(page - 1)}
				class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-[#E4E6E2] text-[#1F2421] hover:bg-[#F4F5F3] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
			>
				<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6" /></svg>
				<span>Sebelumnya</span>
			</button>
			<span class="px-2 text-[#6B726D]">
				Hal <strong class="text-[#1F2421]">{page}</strong> / {totalPages}
			</span>
			<button
				type="button"
				disabled={loading || page >= totalPages}
				onclick={() => onChangePage(page + 1)}
				class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-[#E4E6E2] text-[#1F2421] hover:bg-[#F4F5F3] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
			>
				<span>Berikutnya</span>
				<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6" /></svg>
			</button>
		</div>
	</footer>
</section>
