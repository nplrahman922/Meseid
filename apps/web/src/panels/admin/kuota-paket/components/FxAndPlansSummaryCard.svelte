<script lang="ts">
	import type {
		AdminFxAndPricingPayload,
		AdminPlanPriceItem,
		AdminTopupPackageItem
	} from '../kuota-paket.types';
	import { formatIdr, formatSyncTime, formatUsd } from '../../ringkasan/ringkasan-api.service';

	interface Props {
		data: AdminFxAndPricingPayload | null;
		loading?: boolean;
		busyId?: string | null;
		resettingAll?: boolean;
		onEditPlan: (plan: AdminPlanPriceItem) => void;
		onResetPlanAuto: (plan: AdminPlanPriceItem) => void;
		onEditTopup: (pkg: AdminTopupPackageItem) => void;
		onResetTopupAuto: (pkg: AdminTopupPackageItem) => void;
		onResetAllAuto: () => void;
	}

	let {
		data,
		loading = false,
		busyId = null,
		resettingAll = false,
		onEditPlan,
		onResetPlanAuto,
		onEditTopup,
		onResetTopupAuto,
		onResetAllAuto
	}: Props = $props();

	let hasAnyOverride = $derived(
		Boolean(
			data &&
				(data.plans.some((p) => p.isModifiedFromDefault) ||
					data.topupPackages.some((t) => t.isModifiedFromDefault))
		)
	);
</script>

<section class="rounded-2xl bg-white border border-[#E4E6E2] p-5 shadow-2xs space-y-5">
	<div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
		<div>
			<h2 class="text-sm font-inter font-semibold text-[#1F2421]">
				1. Kurs FX Oracle & Harga Paket (Otomatis FX vs Edit Manual)
			</h2>
			<p class="text-xs font-inter text-[#6B726D] mt-0.5">
				Harga otomatis mengikuti kurs USD/IDR + buffer FX Oracle. Admin dapat mengubah harga USD atau menetapkan harga IDR manual, dan kapan saja menekan <strong>Reset Otomatis</strong>.
			</p>
		</div>

		<button
			type="button"
			disabled={resettingAll || !hasAnyOverride}
			onclick={onResetAllAuto}
			class="inline-flex items-center gap-1.5 self-start lg:self-auto px-3.5 py-2 rounded-xl border text-xs font-inter font-medium transition-colors cursor-pointer disabled:opacity-45 shrink-0 {hasAnyOverride
				? 'bg-[#E9EFEA] border-[#1B4332]/50 text-[#1B4332] hover:bg-[#DCE7DF]'
				: 'bg-[#F7F8F6] border-[#E4E6E2] text-[#6B726D]'}"
		>
			<svg class="w-3.5 h-3.5 shrink-0 {resettingAll ? 'animate-spin' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<polyline points="1 4 1 10 7 10" />
				<path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
			</svg>
			<span>{resettingAll ? 'Mereset Semua...' : 'Reset Semua ke Otomatis FX'}</span>
		</button>
	</div>

	<!-- FX Oracle Live Bar -->
	{#if data?.fx}
		<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-inter">
			<div class="group relative overflow-hidden rounded-xl bg-[#F5FDF4] border border-[#D5E2D9] p-3.5">
				<img
					src="/panel/admin-cards/fx-money-bag.webp?v=overview2d"
					alt=""
					aria-hidden="true"
					loading="lazy"
					class="pointer-events-none select-none absolute inset-y-0 right-0 h-full w-auto max-w-[68%] object-cover object-right opacity-95 transition-transform duration-500 group-hover:scale-105"
					style="mask-image: linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.7) 26%, black 58%); -webkit-mask-image: linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.7) 26%, black 58%);"
				/>
				<div class="relative z-10 min-w-0 max-w-[68%]">
					<div class="text-[11px] font-medium text-[#1B4332]/80">Kurs Efektif Dipakai</div>
					<div class="text-base font-inter font-semibold text-[#1B4332] mt-1">
						{formatIdr(data.fx.appliedRateIdr)} / USD
					</div>
					<div class="text-[10px] text-[#6B726D] mt-1">
						Pembulatan Rp {data.fx.roundingStepIdr.toLocaleString('id-ID')}
					</div>
				</div>
			</div>
			<div class="rounded-xl bg-[#F7F8F6] border border-[#E4E6E2] p-3.5">
				<div class="text-[11px] font-medium text-[#6B726D]">Kurs Mentah Oracle</div>
				<div class="text-base font-inter font-semibold text-[#1F2421] mt-1">
					{formatIdr(data.fx.rawRateIdr)}
				</div>
				<div class="text-[10px] text-[#6B726D] mt-1 truncate" title={data.fx.source}>
					Sumber: {data.fx.source}
				</div>
			</div>
			<div class="rounded-xl bg-[#F7F8F6] border border-[#E4E6E2] p-3.5">
				<div class="text-[11px] font-medium text-[#6B726D]">Buffer Lindung Kurs</div>
				<div class="text-base font-inter font-semibold text-[#1F2421] mt-1">
					+{(data.fx.fxBufferPct * 100).toFixed(1)}%
				</div>
				<div class="text-[10px] text-[#6B726D] mt-1">Antisipasi selisih kurs & fee</div>
			</div>
			<div class="rounded-xl bg-[#F7F8F6] border border-[#E4E6E2] p-3.5">
				<div class="text-[11px] font-medium text-[#6B726D]">Sinkronisasi FX Terakhir</div>
				<div class="text-sm font-inter font-semibold text-[#1F2421] mt-1">
					{formatSyncTime(data.fx.fetchedAt)}
				</div>
				<div class="text-[10px] mt-1 inline-flex items-center gap-1 {data.fx.isStale ? 'text-amber-700 font-medium' : 'text-[#1B4332] font-medium'}">
					<span class="w-1.5 h-1.5 rounded-full {data.fx.isStale ? 'bg-amber-500' : 'bg-[#1B4332]'}"></span>
					<span>{data.fx.isStale ? 'Perlu refresh cache' : 'Oracle sehat'}</span>
				</div>
			</div>
		</div>
	{:else if loading}
		<div class="h-24 rounded-xl bg-[#F4F5F3] animate-pulse"></div>
	{/if}

	<!-- Paket Langganan -->
	{#if data}
		<div class="space-y-3">
			<div class="flex items-center gap-1.5">
				<svg class="w-4 h-4 text-[#1B4332] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 18L4 7l5 4 3-6 3 6 5-4 2 11H2z" /></svg>
				<h3 class="text-xs font-semibold uppercase tracking-wider text-[#374151] font-inter">
					Paket Langganan (Subscriptions)
				</h3>
			</div>
			<div class="grid grid-cols-1 md:grid-cols-3 gap-3.5 items-stretch">
				{#each data.plans as plan (plan.id)}
					{@const isFree = plan.planName === 'gratis'}
					{@const isYearly = plan.billingPeriod === 'yearly'}
					{@const cardBgImg = isFree
						? '/panel/admin-cards/plan-free-gift.webp?v=overview2d'
						: isYearly
							? '/panel/admin-cards/plan-pro-yearly.webp?v=overview2d'
							: '/panel/admin-cards/plan-pro-monthly.webp?v=overview2d'}
					<article class="group relative overflow-hidden rounded-2xl border p-4 flex flex-col justify-between gap-3.5 text-xs font-inter transition-colors {plan.pricingMode === 'manual' ? 'border-amber-300 bg-amber-50/30' : isFree ? 'border-[#E4E6E2] bg-[#F7F8F6]' : isYearly ? 'border-[#D5E2D9] bg-[#F7FDF6]' : 'border-[#E4E6E2] bg-white hover:border-[#D5E2D9]'}">
						<img
							src={cardBgImg}
							alt=""
							aria-hidden="true"
							loading="lazy"
							class="pointer-events-none select-none absolute bottom-0 right-0 h-[82%] w-auto max-w-[66%] object-contain object-right-bottom opacity-95 transition-transform duration-500 group-hover:scale-105"
							style="mask-image: linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.75) 24%, black 55%); -webkit-mask-image: linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.75) 24%, black 55%);"
						/>
						<div class="relative z-10 space-y-3">
							<div class="flex items-start justify-between gap-2.5">
								<div class="min-w-0">
									<div class="font-semibold text-sm text-[#1F2421] leading-snug">
										{plan.displayName}
									</div>
									<div class="text-[11px] text-[#6B726D] mt-0.5">
										{isYearly ? 'Tahunan' : 'Bulanan'} · {plan.durationDays} hari
									</div>
								</div>
								{#if !isFree}
									<span
										class="px-2 py-0.5 rounded-full text-[10px] font-medium border shrink-0 {plan.pricingMode === 'manual'
											? 'bg-amber-100 text-amber-900 border-amber-300'
											: 'bg-[#E9EFEA] text-[#1B4332] border-[#1B4332]/30'}"
									>
										{plan.pricingMode === 'manual' ? 'Manual IDR' : 'Otomatis FX'}
									</span>
								{:else}
									<span class="px-2 py-0.5 rounded-full text-[10px] font-medium border bg-white text-[#4B5563] border-[#E4E6E2] shrink-0">
										Bawaan
									</span>
								{/if}
							</div>

							<div class="pt-1">
								<div class="text-2xl font-inter font-semibold {isFree ? 'text-[#374151]' : 'text-[#1F2421]'}">
									{plan.priceIdr === 0 ? 'Rp 0' : formatIdr(plan.priceIdr)}
								</div>
								<div class="text-[11px] text-[#6B726D] mt-0.5">
									Kredit AI: <strong class="text-[#1B4332]">{formatUsd(plan.monthlyCreditUsd, 2)}/bln</strong>
									{#if !isFree}
										· Dasar <strong>{formatUsd(plan.basePriceUsd, 2)}</strong>
										{#if plan.pricingMode === 'manual'}
											· Auto: <span class="line-through">{formatIdr(plan.autoPriceIdr)}</span>
										{/if}
									{/if}
								</div>
							</div>
						</div>

						{#if !isFree}
							<div class="relative z-10 flex items-center gap-2 pt-3 border-t border-[#F4F5F3]">
								<button
									type="button"
									onclick={() => onEditPlan(plan)}
									class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/90 border border-[#E4E6E2] text-[#1F2421] hover:bg-white hover:border-[#D1D5DB] font-medium cursor-pointer transition-colors"
								>
									<svg class="w-3.5 h-3.5 shrink-0 text-[#4B5563]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
										<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
										<path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
									</svg>
									<span>Edit Harga</span>
								</button>
								{#if plan.isModifiedFromDefault}
									<button
										type="button"
										disabled={busyId === plan.id}
										onclick={() => onResetPlanAuto(plan)}
										class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E9EFEA] text-[#1B4332] hover:bg-[#DCE7DF] font-medium cursor-pointer disabled:opacity-50 transition-colors"
									>
										<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
											<polyline points="1 4 1 10 7 10" />
											<path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
										</svg>
										<span>{busyId === plan.id ? 'Mereset...' : 'Reset Otomatis'}</span>
									</button>
								{/if}
							</div>
						{:else}
							<div class="relative z-10 pt-3 border-t border-[#E4E6E2]/70 text-[11px] text-[#6B726D]">
								Otomatis aktif untuk pendaftaran tenant UMKM baru.
							</div>
						{/if}
					</article>
				{/each}
			</div>
		</div>

		<!-- Paket Top-Up Kredit AI USD -->
		<div class="space-y-3">
			<div class="flex items-center gap-1.5">
				<svg class="w-4 h-4 text-[#1B4332] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="6" /><path d="M18.09 10.37A6 6 0 1 1 10.34 18" /><path d="M7 6h1v4" /><path d="M16.71 13.88L18.12 15.29" /></svg>
				<h3 class="text-xs font-semibold uppercase tracking-wider text-[#374151] font-inter">
					Paket Top-Up Kredit AI USD
				</h3>
			</div>
			<div class="overflow-x-auto border border-[#E4E6E2] rounded-xl">
				<table class="w-full text-left border-collapse min-w-[740px] text-xs font-inter">
					<thead>
						<tr class="border-b border-[#E4E6E2] bg-[#F7F8F6] text-[11px] uppercase tracking-wider text-[#6B726D]">
							<th class="py-2.5 px-3.5 font-medium">Paket Top-Up</th>
							<th class="py-2.5 px-3 font-medium text-right">Harga USD & Kredit</th>
							<th class="py-2.5 px-3 font-medium text-right">Harga Aktif (Owner)</th>
							<th class="py-2.5 px-3 font-medium text-center">Mode Harga</th>
							<th class="py-2.5 px-3.5 font-medium text-right">Aksi</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-[#F4F5F3]">
						{#each data.topupPackages as pkg (pkg.id)}
							<tr class="hover:bg-[#F7F8F6]">
								<td class="py-3 px-3.5">
									<div class="font-medium text-[#1F2421]">
										{pkg.displayName}
										{#if !pkg.isActive}
											<span class="ml-1 px-1.5 py-0.5 rounded bg-red-50 text-red-700 text-[10px]">Nonaktif</span>
										{/if}
									</div>
									<div class="text-[10px] text-[#6B726D]">
										<code>{pkg.packageCode}</code> · Aktif {pkg.durationDays} hari
									</div>
								</td>
								<td class="py-3 px-3 text-right">
									<div class="font-medium text-[#1F2421]">{formatUsd(pkg.basePriceUsd, 2)}</div>
									<div class="text-[10px] text-[#1B4332]">
										Dapat {formatUsd(pkg.creditUsdAmount, 2)}
										{#if pkg.bonusUsd > 0}
											(+{formatUsd(pkg.bonusUsd, 2)} bonus)
										{/if}
									</div>
								</td>
								<td class="py-3 px-3 text-right">
									<div class="font-semibold text-[#1F2421]">{formatIdr(pkg.priceIdr)}</div>
									{#if pkg.pricingMode === 'manual'}
										<div class="text-[10px] text-[#6B726D]">
											Auto FX: <span class="line-through">{formatIdr(pkg.autoPriceIdr)}</span>
										</div>
									{/if}
								</td>
								<td class="py-3 px-3 text-center">
									<span
										class="inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium border {pkg.pricingMode === 'manual'
											? 'bg-amber-100 text-amber-900 border-amber-300'
											: 'bg-[#E9EFEA] text-[#1B4332] border-[#1B4332]/30'}"
									>
										{pkg.pricingMode === 'manual' ? 'Manual IDR' : 'Otomatis FX'}
									</span>
								</td>
								<td class="py-3 px-3.5 text-right">
									<div class="inline-flex items-center justify-end gap-1.5">
										<button
											type="button"
											onclick={() => onEditTopup(pkg)}
											title="Edit harga paket"
											aria-label="Edit harga paket"
											class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E4E6E2] text-[#1F2421] hover:bg-[#F7F8F6] text-[11px] font-medium cursor-pointer transition-colors"
										>
											<svg class="w-3.5 h-3.5 shrink-0 text-[#4B5563]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
												<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
												<path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
											</svg>
											<span>Edit</span>
										</button>
										{#if pkg.isModifiedFromDefault}
											<button
												type="button"
												disabled={busyId === pkg.id}
												onclick={() => onResetTopupAuto(pkg)}
												title="Reset ke harga otomatis FX"
												aria-label="Reset ke harga otomatis FX"
												class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#E9EFEA] text-[#1B4332] hover:bg-[#DCE7DF] text-[11px] font-medium cursor-pointer disabled:opacity-50 transition-colors"
											>
												<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
													<polyline points="1 4 1 10 7 10" />
													<path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
												</svg>
												<span>Reset Auto</span>
											</button>
										{/if}
									</div>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</div>
	{/if}
</section>
