<script lang="ts">
	import type { AdminOwnerDetailPayload } from '../daftar-owner.types';
	import {
		formatDateTimeWib,
		formatShortDate,
		getPlanBadgeMeta
	} from '../daftar-owner-api.service';
	import { formatCompactNumber, formatIdr, formatUsd } from '../../ringkasan/ringkasan-api.service';
	import OwnerQuickActionsPanel from './OwnerQuickActionsPanel.svelte';

	interface Props {
		open: boolean;
		detail: AdminOwnerDetailPayload | null;
		loading?: boolean;
		errorMessage?: string | null;
		onClose: () => void;
		onRetry: () => void;
		onMutated: () => Promise<void> | void;
		onNavigateTab?: (tabId: string) => void;
	}

	let {
		open,
		detail,
		loading = false,
		errorMessage = null,
		onClose,
		onRetry,
		onMutated,
		onNavigateTab
	}: Props = $props();

	let copiedUuid = $state(false);

	async function copyOwnerUuid(uuid: string) {
		try {
			await navigator.clipboard.writeText(uuid);
			copiedUuid = true;
			setTimeout(() => {
				copiedUuid = false;
			}, 1800);
		} catch {
			// clipboard not available
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (open && e.key === 'Escape') {
			onClose();
		}
	}

	function paymentStatusBadge(status: string): string {
		if (status === 'settlement' || status === 'capture') {
			return 'bg-[#E9EFEA] text-[#1B4332] border-[#1B4332]/30';
		}
		if (status === 'pending') {
			return 'bg-amber-50 text-amber-700 border-amber-200';
		}
		return 'bg-red-50 text-red-700 border-red-200';
	}
</script>

<svelte:window onkeydown={handleKeydown} />

{#if open}
	<div class="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Detail Metadata Owner">
		<button
			type="button"
			aria-label="Tutup panel detail owner"
			onclick={onClose}
			class="fixed inset-0 bg-black/30 backdrop-blur-[1px] cursor-pointer"
		></button>

		<aside class="relative z-10 w-full max-w-xl bg-white h-full shadow-2xl border-l border-[#E4E6E2] flex flex-col">
			<!-- Drawer Header -->
			<div class="px-5 py-4 border-b border-[#E4E6E2] bg-[#F7F8F6] flex items-start justify-between gap-3 shrink-0">
				<div class="min-w-0">
					<div class="flex flex-wrap items-center gap-2">
						<h2 class="text-sm font-inter font-semibold text-[#1F2421] truncate">{detail?.owner.businessName || 'Detail Metadata Owner'}</h2>
						{#if detail}
							<span class="px-2 py-0.5 rounded-full text-[10px] font-medium border {detail.owner.status === 'suspended' ? 'bg-red-50 text-red-700 border-red-200' : 'bg-[#E9EFEA] text-[#1B4332] border-[#1B4332]/30'}">
								{detail.owner.status === 'suspended' ? 'Ditangguhkan' : 'Aktif'}
							</span>
						{/if}
					</div>
					{#if detail}
						<p class="text-xs font-inter text-[#4B5563] mt-0.5 truncate">{detail.owner.email}</p>
						<div class="flex items-center gap-2 mt-1.5">
							<code class="text-[10px] text-[#6B726D] bg-white border border-[#E4E6E2] px-1.5 py-0.5 rounded">
								{detail.owner.ownerId}
							</code>
							<button
								type="button"
								onclick={() => copyOwnerUuid(detail.owner.ownerId)}
								class="inline-flex items-center gap-1 text-[11px] font-inter font-medium text-[#1B4332] hover:underline cursor-pointer"
							>
								{#if copiedUuid}
									<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
									<span>Tersalin</span>
								{:else}
									<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>
									<span>Salin UUID</span>
								{/if}
							</button>
						</div>
					{/if}
				</div>

				<button
					type="button"
					onclick={onClose}
					title="Tutup detail"
					aria-label="Tutup detail"
					class="p-1.5 rounded-lg text-[#6B726D] hover:bg-[#E4E6E2]/60 hover:text-[#1F2421] cursor-pointer shrink-0"
				>
					<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
				</button>
			</div>

			<!-- Drawer Content -->
			<div class="flex-1 overflow-y-auto p-5 space-y-5 text-xs font-inter">
				{#if loading && !detail}
					<div class="space-y-3 animate-pulse">
						<div class="h-24 rounded-xl bg-[#F4F5F3]"></div>
						<div class="h-32 rounded-xl bg-[#F4F5F3]"></div>
						<div class="h-36 rounded-xl bg-[#F4F5F3]"></div>
					</div>
				{:else if errorMessage}
					<div class="rounded-xl bg-red-50 border border-red-200 p-4 text-red-700 space-y-2">
						<p>{errorMessage}</p>
						<button
							type="button"
							onclick={onRetry}
							class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-red-200 text-xs font-medium cursor-pointer"
						>
							<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36" /><polyline points="21 3 21 9 15 9" /></svg>
							<span>Muat Ulang Detail</span>
						</button>
					</div>
				{:else if detail}
					{@const planBadge = getPlanBadgeMeta(detail.subscription.planTier)}

					<!-- 1. Profil & Langganan -->
					<section class="rounded-xl border border-[#E4E6E2] p-4 space-y-3">
						<div class="flex items-center justify-between">
							<h3 class="text-xs font-semibold uppercase tracking-wider text-[#374151]">
								Profil & Langganan
							</h3>
							<span class="px-2 py-0.5 rounded-full text-[11px] font-medium border {planBadge.classes}">
								{planBadge.label}
							</span>
						</div>

						<dl class="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
							<div>
								<dt class="text-[#6B726D]">Tipe Bisnis</dt>
								<dd class="font-medium text-[#1F2421]">{detail.owner.businessType}</dd>
							</div>
							<div>
								<dt class="text-[#6B726D]">Zona Waktu</dt>
								<dd class="font-medium text-[#1F2421]">{detail.owner.timezone}</dd>
							</div>
							<div>
								<dt class="text-[#6B726D]">Onboarding</dt>
								<dd class="font-medium text-[#1F2421]">
									{detail.owner.onboardingCompleted ? 'Selesai' : 'Belum Selesai'}
								</dd>
							</div>
							<div>
								<dt class="text-[#6B726D]">Bergabung</dt>
								<dd class="font-medium text-[#1F2421]">{formatDateTimeWib(detail.owner.createdAt)}</dd>
							</div>
							<div>
								<dt class="text-[#6B726D]">Paket & Status</dt>
								<dd class="font-medium text-[#1F2421]">
									{detail.subscription.planName} ({detail.subscription.status})
								</dd>
							</div>
							<div>
								<dt class="text-[#6B726D]">Periode Berakhir</dt>
								<dd class="font-medium text-[#1F2421]">
									{formatShortDate(detail.subscription.currentPeriodEnd)}
									{#if detail.subscription.cancelAtPeriodEnd}
										<span class="text-amber-700"> (Akan berhenti)</span>
									{/if}
								</dd>
							</div>
						</dl>

						{#if detail.owner.suspendedReason}
							<div class="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-red-700">
								<strong>Alasan Penangguhan:</strong> {detail.owner.suspendedReason}
							</div>
						{/if}
					</section>

					<!-- 2. Kanal & Google Integration (Metadata Only) -->
					<section class="rounded-xl border border-[#E4E6E2] p-4 space-y-3">
						<div class="flex items-center justify-between">
							<h3 class="text-xs font-semibold uppercase tracking-wider text-[#374151]">
								Integrasi Kanal & Google (Metadata)
							</h3>
							<span class="text-[11px] text-[#6B726D]">{detail.channels.length} kanal</span>
						</div>

						<div class="flex flex-wrap gap-2">
							{#if detail.channels.length === 0}
								<span class="text-[#6B726D]">Belum ada kanal WhatsApp/Telegram terpasang.</span>
							{:else}
								{#each detail.channels as ch (ch.id)}
									<span
										class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] {ch.status === 'connected'
											? 'bg-[#E9EFEA] border-[#1B4332]/30 text-[#1B4332]'
											: 'bg-[#F7F8F6] border-[#E4E6E2] text-[#4B5563]'}"
									>
										<span class="w-1.5 h-1.5 rounded-full {ch.status === 'connected' ? 'bg-[#1B4332]' : 'bg-[#9CA3AF]'}"></span>
										<span class="uppercase font-medium">{ch.channel}</span>
										<span>· {ch.status}</span>
									</span>
								{/each}
							{/if}
						</div>

						<div class="pt-2 border-t border-[#F4F5F3] flex flex-wrap items-center justify-between gap-2">
							<div>
								<span class="text-[#6B726D]">Google Workspace:</span>
								<strong class="ml-1 text-[#1F2421] capitalize">{detail.google.status}</strong>
								{#if detail.google.updatedAt}
									<span class="text-[11px] text-[#8A918C] ml-1">
										({formatShortDate(detail.google.updatedAt)})
									</span>
								{/if}
							</div>
							<div class="flex items-center gap-1.5">
								<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] border {detail.google.hasCalendarScope ? 'bg-[#E9EFEA] text-[#1B4332] border-[#1B4332]/30' : 'bg-[#F4F5F3] text-[#8A918C] border-[#E4E6E2]'}">
									<span>Calendar</span>{#if detail.google.hasCalendarScope}<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>{:else}<span>—</span>{/if}
								</span>
								<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] border {detail.google.hasDriveScope ? 'bg-[#E9EFEA] text-[#1B4332] border-[#1B4332]/30' : 'bg-[#F4F5F3] text-[#8A918C] border-[#E4E6E2]'}">
									<span>Drive</span>{#if detail.google.hasDriveScope}<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>{:else}<span>—</span>{/if}
								</span>
							</div>
						</div>
					</section>

					<!-- 3. Dompet Kredit AI & Lot Aktif -->
					<section class="rounded-xl border border-[#E4E6E2] p-4 space-y-3">
						<div class="flex items-center justify-between">
							<h3 class="text-xs font-semibold uppercase tracking-wider text-[#374151]">
								Dompet Kredit AI
							</h3>
							<span class="text-[11px] text-[#6B726D]">
								Kurs: {formatIdr(detail.wallet.fxRateIdr)}/USD
							</span>
						</div>

						<div class="grid grid-cols-3 gap-2">
							<div class="rounded-lg bg-[#F7F8F6] border border-[#E4E6E2] p-2.5">
								<div class="text-[10px] text-[#6B726D]">Total Saldo</div>
								<div class="font-semibold text-[#1F2421] mt-0.5">
									{formatUsd(detail.wallet.totalCreditUsd, 4)}
								</div>
								<div class="text-[10px] text-[#1B4332]">
									≈ {formatIdr(detail.wallet.totalCreditUsd * detail.wallet.fxRateIdr)}
								</div>
							</div>
							<div class="rounded-lg bg-[#F7F8F6] border border-[#E4E6E2] p-2.5">
								<div class="text-[10px] text-[#6B726D]">Included</div>
								<div class="font-semibold text-[#1F2421] mt-0.5">
									{formatUsd(detail.wallet.includedBalanceUsd, 4)}
								</div>
								<div class="text-[10px] text-[#6B726D]">
									dari {formatUsd(detail.wallet.includedAllowanceUsd, 2)}
								</div>
							</div>
							<div class="rounded-lg bg-[#F7F8F6] border border-[#E4E6E2] p-2.5">
								<div class="text-[10px] text-[#6B726D]">Top-Up / Grant</div>
								<div class="font-semibold text-[#1F2421] mt-0.5">
									{formatUsd(detail.wallet.topupBalanceUsd, 4)}
								</div>
								<div class="text-[10px] text-[#6B726D]">
									Harian: {formatUsd(detail.wallet.dailySpentUsd, 4)}
								</div>
							</div>
						</div>

						{#if detail.wallet.activeLots.length > 0}
							<div class="space-y-1.5">
								<div class="text-[11px] font-medium text-[#4B5563]">
									Lot Kredit Aktif ({detail.wallet.activeLots.length})
								</div>
								<div class="divide-y divide-[#F4F5F3] border border-[#E4E6E2] rounded-lg">
									{#each detail.wallet.activeLots as lot (lot.id)}
										<div class="px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
											<div>
												<span class="font-medium text-[#1F2421] capitalize">{lot.source.replace('_', ' ')}</span>
												{#if lot.packageCode}
													<span class="text-[#6B726D]"> · {lot.packageCode}</span>
												{/if}
												<div class="text-[10px] text-[#8A918C]">
													Exp: {formatShortDate(lot.expiresAt)}
												</div>
											</div>
											<div class="text-right">
												<div class="font-medium text-[#1B4332]">{formatUsd(lot.remainingUsd, 4)}</div>
												<div class="text-[10px] text-[#8A918C]">dari {formatUsd(lot.purchasedUsd, 2)}</div>
											</div>
										</div>
									{/each}
								</div>
							</div>
						{/if}
					</section>

					<!-- 4. Telemetri AI 30 Hari -->
					<section class="rounded-xl border border-[#E4E6E2] p-4 space-y-2.5">
						<h3 class="text-xs font-semibold uppercase tracking-wider text-[#374151]">
							Telemetri AI (30 Hari Terakhir)
						</h3>
						<div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
							<div class="rounded-lg bg-[#F7F8F6] border border-[#E4E6E2] p-2">
								<div class="text-[#6B726D]">Requests</div>
								<div class="font-semibold text-[#1F2421] mt-0.5">
									{detail.usage30d.requestsCount.toLocaleString('id-ID')}
								</div>
							</div>
							<div class="rounded-lg bg-[#F7F8F6] border border-[#E4E6E2] p-2">
								<div class="text-[#6B726D]">Total Token</div>
								<div class="font-semibold text-[#1F2421] mt-0.5">
									{formatCompactNumber(detail.usage30d.totalTokens)}
								</div>
							</div>
							<div class="rounded-lg bg-[#F7F8F6] border border-[#E4E6E2] p-2">
								<div class="text-[#6B726D]">Billed / Prov</div>
								<div class="font-semibold text-[#1F2421] mt-0.5">
									{formatUsd(detail.usage30d.billedCostUsd, 4)}
								</div>
								<div class="text-[10px] text-[#8A918C]">
									Modal {formatUsd(detail.usage30d.providerCostUsd, 4)}
								</div>
							</div>
							<div class="rounded-lg bg-[#F7F8F6] border border-[#E4E6E2] p-2">
								<div class="text-[#6B726D]">Avg Latency</div>
								<div class="font-semibold text-[#1F2421] mt-0.5">
									{detail.usage30d.avgLatencyMs.toLocaleString('id-ID')} ms
								</div>
							</div>
						</div>
					</section>

					<!-- 5. Aksi Cepat Billing -->
					<OwnerQuickActionsPanel
						ownerId={detail.owner.ownerId}
						proIsUnlimited={detail.subscription.proIsUnlimited}
						{onMutated}
						{onNavigateTab}
					/>

					<!-- 6. Riwayat Pembayaran Midtrans -->
					<section class="rounded-xl border border-[#E4E6E2] p-4 space-y-2.5">
						<div class="flex items-center justify-between">
							<h3 class="text-xs font-semibold uppercase tracking-wider text-[#374151]">
								Riwayat Pembayaran Midtrans
							</h3>
							<span class="text-[11px] text-[#6B726D]">Maks 10 terbaru</span>
						</div>

						{#if detail.recentPayments.length === 0}
							<p class="text-[#6B726D]">Belum ada riwayat transaksi Midtrans untuk owner ini.</p>
						{:else}
							<div class="divide-y divide-[#F4F5F3] border border-[#E4E6E2] rounded-lg">
								{#each detail.recentPayments as pay (pay.id)}
									<div class="px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
										<div class="min-w-0">
											<div class="font-medium text-[#1F2421] truncate">{pay.orderId}</div>
											<div class="text-[10px] text-[#6B726D] capitalize">
												{pay.productType} · {formatDateTimeWib(pay.createdAt)}
											</div>
										</div>
										<div class="text-right shrink-0">
											<div class="font-semibold text-[#1F2421]">{formatIdr(pay.grossAmount)}</div>
											<span class="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] border {paymentStatusBadge(pay.status)}">
												{pay.status}
											</span>
										</div>
									</div>
								{/each}
							</div>
						{/if}
					</section>
				{/if}
			</div>
		</aside>
	</div>
{/if}
