<script lang="ts">
	import type { LivePlanPriceItem, WalletSnapshot } from '../langganan.types';
	import PlanTrustStrip from './PlanTrustStrip.svelte';

	interface Props {
		isYearly?: boolean;
		wallet?: WalletSnapshot | null;
		proMonthly?: LivePlanPriceItem | null;
		proYearly?: LivePlanPriceItem | null;
		busyOrder?: boolean;
		onToggle?: (yearly: boolean) => void;
		onSelectPro?: (interval: 'monthly' | 'yearly') => void;
	}

	let {
		isYearly = $bindable(false),
		wallet = null,
		proMonthly = null,
		proYearly = null,
		busyOrder = false,
		onToggle,
		onSelectPro
	}: Props = $props();

	let activePro = $derived(isYearly ? proYearly : proMonthly);
	let priceUsd = $derived(activePro?.basePriceUsd ?? (isYearly ? 50 : 5));
	let priceIdr = $derived(activePro?.priceIdr ?? (isYearly ? 930500 : 93500));
	let dailyApproxIdr = $derived(Math.round(priceIdr / (isYearly ? 365 : 30) / 50) * 50);
	let freeDailyUsd = $derived(wallet?.freeDailyLimitUsd ?? 0.01);
	let freeWeeklyUsd = $derived(wallet?.freeWeeklyLimitUsd ?? 0.035);
	let buttonText = $derived(
		wallet?.isPro
			? (isYearly ? `Perpanjang Pro Tahunan (Rp ${priceIdr.toLocaleString('id-ID')})` : `Perpanjang Pro Bulanan (Rp ${priceIdr.toLocaleString('id-ID')})`)
			: (isYearly ? `Upgrade ke Pro Tahunan (Rp ${priceIdr.toLocaleString('id-ID')})` : `Upgrade ke Pro Bulanan (Rp ${priceIdr.toLocaleString('id-ID')})`)
	);

	function setBillingCycle(yearly: boolean) {
		if (isYearly === yearly) return;
		isYearly = yearly;
		onToggle?.(yearly);
	}
</script>

<section aria-label="Paket Langganan Usaha" class="space-y-5 pt-2">
	<!-- Section Header + Inline Segmented Toggle -->
	<div class="flex flex-wrap items-center justify-between gap-4">
		<div class="space-y-1">
			<h2 class="text-lg sm:text-xl font-semibold text-[#1F2421]">Paket Langganan Usaha</h2>
			<p class="text-xs sm:text-sm font-inter text-[#6B726D]">
				Pilih skala yang pas untuk bisnis Anda. Pembayaran terverifikasi otomatis via Midtrans.
			</p>
		</div>

		<div class="inline-flex items-center p-1 rounded-xl border border-[#E5E5DF] bg-white text-xs">
			<button
				type="button"
				onclick={() => setBillingCycle(false)}
				class="px-3.5 py-1.5 rounded-lg font-medium transition-colors cursor-pointer {!isYearly
					? 'bg-[#16A34A] text-white'
					: 'text-[#6B726D] hover:text-[#1F2421]'}"
			>
				Bulanan
			</button>
			<button
				type="button"
				onclick={() => setBillingCycle(true)}
				class="px-3.5 py-1.5 rounded-lg font-medium transition-colors cursor-pointer flex items-center gap-1.5 {isYearly
					? 'bg-[#16A34A] text-white'
					: 'text-[#6B726D] hover:text-[#1F2421]'}"
			>
				<span>Tahunan</span>
				<span class="px-1.5 py-0.5 rounded-full text-[10px] font-semibold {isYearly ? 'bg-white/20 text-white' : 'bg-[#EEF5F0] text-[#1D5E37] border border-[#D1E0D3]'}">
					Hemat 2 Bln
				</span>
			</button>
		</div>
	</div>

	<!-- 2 Plan Cards -->
	<div class="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
		<!-- Gratis Card -->
		<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-6 sm:p-7 flex flex-col justify-between space-y-6">
			<div class="space-y-5">
				<div class="flex items-start justify-between gap-3">
					<div>
						<span class="text-[11px] font-semibold uppercase tracking-wider text-[#6B726D]">Paket Pemula</span>
						<h3 class="text-xl font-semibold text-[#1F2421] mt-0.5">Gratis Selamanya</h3>
					</div>
					<span class="px-2.5 py-1 rounded-full text-xs font-mono border border-[#E5E5DF] bg-[#FAF9F6] text-[#6B726D]">
						2 Kanal
					</span>
				</div>

				<div class="flex flex-wrap items-baseline gap-2">
					<span class="text-3xl font-inter font-normal text-[#1F2421] tabular-nums">Rp 0</span>
					<span class="text-xs font-mono text-[#6B726D]">/ selamanya · tanpa kartu kredit</span>
				</div>

				<div class="rounded-xl border border-[#E5E5DF] bg-[#FAF9F6] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
					{#if wallet?.freeIsUnlimited}
						<span class="font-medium text-[#1D5E37]">Promo Unlimited Aktif ({wallet.freePromoLabel || 'Bebas batas mingguan'})</span>
					{:else}
						<span class="font-medium text-[#1F2421]">Kuota Harian ${freeDailyUsd.toFixed(4)} · Mingguan ${freeWeeklyUsd.toFixed(4)}</span>
						<span class="font-mono text-[#6B726D]">Reset 00:00 &amp; Senin</span>
					{/if}
				</div>

				<ul class="space-y-2.5 text-xs text-[#374151]">
					<li class="flex items-start gap-2.5">
						<span class="w-4 h-4 rounded-full bg-[#EEF5F0] border border-[#D1E0D3] text-[#16A34A] flex items-center justify-center shrink-0 mt-0.5">
							<svg class="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
						</span>
						<span><strong>Asisten WhatsApp &amp; Telegram 24 Jam</strong> dengan model Nemotron Free ($0).</span>
					</li>
					<li class="flex items-start gap-2.5">
						<span class="w-4 h-4 rounded-full bg-[#EEF5F0] border border-[#D1E0D3] text-[#16A34A] flex items-center justify-center shrink-0 mt-0.5">
							<svg class="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
						</span>
						<span><strong>Pengaman Anti-Spam &amp; Knowledge Base</strong> dasar untuk jawaban usaha.</span>
					</li>
					<li class="flex items-start gap-2.5">
						<span class="w-4 h-4 rounded-full bg-[#EEF5F0] border border-[#D1E0D3] text-[#16A34A] flex items-center justify-center shrink-0 mt-0.5">
							<svg class="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
						</span>
						<span><strong>Jadwal &amp; Pengingat Dasar</strong> langsung dari percakapan pelanggan.</span>
					</li>
					<li class="flex items-start gap-2.5 text-[#8A918C]">
						<span class="w-4 h-4 rounded-full bg-[#F3F3EE] flex items-center justify-center shrink-0 mt-0.5">
							<svg class="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
						</span>
						<span>Baca Foto Struk, Pesan Suara (Voice Note), &amp; Pencarian Internet otomatis.</span>
					</li>
					<li class="flex items-start gap-2.5 text-[#8A918C]">
						<span class="w-4 h-4 rounded-full bg-[#F3F3EE] flex items-center justify-center shrink-0 mt-0.5">
							<svg class="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
						</span>
						<span>Pembukuan Otomatis SAK EMKM (Google Sheets 15 Tab) &amp; Ekspor PDF/Excel.</span>
					</li>
				</ul>
			</div>

			<div class="pt-3 border-t border-[#F3F3EE]">
				{#if !wallet?.isPro}
					<span class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#D1D5DB] bg-white text-xs font-medium text-[#1F2421]">
						<span class="w-2 h-2 rounded-full bg-[#16A34A]"></span>
						Paket Aktif Saat Ini
					</span>
				{:else}
					<span class="text-xs font-mono text-[#6B726D]">Paket dasar akun Anda sebelumnya</span>
				{/if}
			</div>
		</div>

		<!-- Pro UMKM Card -->
		<div class="relative bg-[#EEF5F0]/60 rounded-2xl border-2 border-[#22C55E] p-6 sm:p-7 flex flex-col justify-between space-y-6">
			<div class="absolute -top-3 right-6 px-3 py-0.5 rounded-full bg-[#16A34A] text-white text-[11px] font-semibold tracking-wide">
				PALING POPULER · UMKM
			</div>

			<div class="space-y-5">
				<div class="flex items-start justify-between gap-3">
					<div>
						<span class="text-[11px] font-semibold uppercase tracking-wider text-[#1D5E37]">Otomasi Penuh AI + Pembukuan</span>
						<h3 class="text-xl font-semibold text-[#1F2421] mt-0.5">Pro UMKM</h3>
					</div>
					<span class="px-2.5 py-1 rounded-full text-xs font-mono bg-white border border-[#D1E0D3] text-[#1D5E37] font-semibold">
						${priceUsd.toFixed(2)} USD
					</span>
				</div>

				<div class="space-y-1">
					<div class="flex flex-wrap items-baseline gap-2">
						<span class="text-3xl font-inter font-normal text-[#1F2421] tabular-nums">Rp {priceIdr.toLocaleString('id-ID')}</span>
						<span class="text-xs font-mono text-[#6B726D]">/ {isYearly ? 'tahun' : 'bulan'}</span>
						<span class="text-xs font-mono font-medium text-[#1D5E37]">
							(~Rp {dailyApproxIdr.toLocaleString('id-ID')}/hari{isYearly ? ' · Hemat 17%' : ''})
						</span>
					</div>
					<p class="text-xs text-[#4B5563]">
						Sudah termasuk <strong class="text-[#1F2421]">$2.00 kredit AI setiap 30 hari</strong> (terisi ulang otomatis setiap bulan meski berlangganan tahunan).
					</p>
				</div>

				<div class="grid grid-cols-3 gap-2 text-center">
					<div class="rounded-xl border border-[#D1E0D3] bg-white p-2.5">
						<div class="text-xs font-semibold text-[#1F2421]">Pembukuan</div>
						<div class="text-[11px] text-[#6B726D]">SAK EMKM 15 Tab</div>
					</div>
					<div class="rounded-xl border border-[#D1E0D3] bg-white p-2.5">
						<div class="text-xs font-semibold text-[#1F2421]">Foto &amp; Suara</div>
						<div class="text-[11px] text-[#6B726D]">Struk &amp; Voice Note</div>
					</div>
					<div class="rounded-xl border border-[#D1E0D3] bg-white p-2.5">
						<div class="text-xs font-semibold text-[#1F2421]">AI Kelas Atas</div>
						<div class="text-[11px] text-[#6B726D]">GPT-4o &amp; Gemini</div>
					</div>
				</div>

				<ul class="space-y-2.5 text-xs text-[#374151]">
					<li class="flex items-start gap-2.5">
						<span class="w-4 h-4 rounded-full bg-[#16A34A] text-white flex items-center justify-center shrink-0 mt-0.5">
							<svg class="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
						</span>
						<span><strong>Pembukuan Otomatis SAK EMKM</strong> dari chat + sinkron ke 4 Google Sheets (15 Tab).</span>
					</li>
					<li class="flex items-start gap-2.5">
						<span class="w-4 h-4 rounded-full bg-[#16A34A] text-white flex items-center justify-center shrink-0 mt-0.5">
							<svg class="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
						</span>
						<span><strong>Ekspor &amp; Kirim Dokumen Bisnis</strong> (Invoice, Kwitansi, PDF, Excel, DOCX langsung via WA).</span>
					</li>
					<li class="flex items-start gap-2.5">
						<span class="w-4 h-4 rounded-full bg-[#16A34A] text-white flex items-center justify-center shrink-0 mt-0.5">
							<svg class="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
						</span>
						<span><strong>Baca Foto Struk/Nota &amp; Pesan Suara</strong> + Pencarian Info Internet terkini.</span>
					</li>
					<li class="flex items-start gap-2.5">
						<span class="w-4 h-4 rounded-full bg-[#16A34A] text-white flex items-center justify-center shrink-0 mt-0.5">
							<svg class="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
						</span>
						<span><strong>Bebas Pilih Model AI Pro</strong> (Gemini Flash/Pro, GPT-4o) untuk Asisten Pribadi &amp; Admin Toko.</span>
					</li>
					<li class="flex items-start gap-2.5">
						<span class="w-4 h-4 rounded-full bg-[#16A34A] text-white flex items-center justify-center shrink-0 mt-0.5">
							<svg class="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
						</span>
						<span><strong>Tetap Jalan Walau Saldo $0:</strong> otomatis turun aman ke Nemotron Free, Pembukuan &amp; Dokumen tetap aktif.</span>
					</li>
				</ul>
			</div>

			<div class="space-y-2.5 pt-3 border-t border-[#D1E0D3]">
				{#if wallet?.isPro && wallet?.proIsUnlimited}
					<div class="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#D1E0D3] bg-white text-xs font-semibold text-[#1D5E37]">
						<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
							<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
						</svg>
						<span>Mode Pro Unlimited Sedang Aktif</span>
					</div>
				{:else}
					<button
						type="button"
						disabled={busyOrder}
						onclick={() => onSelectPro?.(isYearly ? 'yearly' : 'monthly')}
						class="w-full px-5 py-2.5 text-xs sm:text-sm font-medium text-white bg-[#22C55E] hover:bg-[#16A34A] rounded-xl transition-colors cursor-pointer disabled:opacity-50"
					>
						{busyOrder ? 'Menyiapkan Pembayaran...' : buttonText}
					</button>
					<p class="text-[11px] text-[#6B726D] font-mono text-center">
						Aktif otomatis · Harga Rupiah terkunci di Midtrans selama 30 menit
					</p>
				{/if}
			</div>
		</div>
	</div>

	<PlanTrustStrip />
</section>
