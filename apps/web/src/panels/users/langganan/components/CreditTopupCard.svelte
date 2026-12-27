<script lang="ts">
	import type {
		FxQuoteInfo,
		LiveTopupPackageItem,
		WalletSnapshot
	} from '../langganan.types';

	interface Props {
		wallet?: WalletSnapshot | null;
		fx?: FxQuoteInfo | null;
		topupPackages?: LiveTopupPackageItem[];
		busyOrder?: boolean;
		onBuyTopup?: (packageCode: string) => void;
		onUpgradePro?: () => void;
	}

	let {
		wallet = null,
		fx = null,
		topupPackages = [],
		busyOrder = false,
		onBuyTopup,
		onUpgradePro
	}: Props = $props();

	let selectedPkgCode = $state<string>('credit_standard');

	$effect(() => {
		if (topupPackages.length > 0 && !topupPackages.some((p) => p.packageCode === selectedPkgCode)) {
			selectedPkgCode = topupPackages[1]?.packageCode || topupPackages[0].packageCode;
		}
	});

	let selectedPkg = $derived(
		topupPackages.find((p) => p.packageCode === selectedPkgCode) || topupPackages[0] || null
	);
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-6 space-y-4 flex flex-col justify-between h-full">
	<div class="space-y-4">
		<div class="flex items-start justify-between gap-2">
			<div>
				<span class="text-[11px] font-semibold uppercase tracking-wider text-[#6B726D]">Isi Ulang Instan</span>
				<h2 class="text-base font-semibold text-[#1F2421] mt-0.5">Top-Up Kredit AI (USD)</h2>
			</div>
			{#if fx}
				<span class="text-[11px] font-mono px-2 py-0.5 rounded bg-[#FAF9F6] border border-[#E5E5DF] text-[#6B726D]">
					QRIS / VA
				</span>
			{/if}
		</div>

		{#if !wallet?.isPro}
			<div class="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3 text-xs text-amber-900">
				<p class="font-semibold">Top-Up Terbuka Setelah Upgrade Pro</p>
				<p class="leading-relaxed">
					Paket Gratis tidak membutuhkan isi ulang saldo. Aktifkan Pro UMKM ($5.00/bln, sudah termasuk $2.00 kredit) untuk membuka Top-Up USD dan pilihan AI kelas atas.
				</p>
				<button
					type="button"
					onclick={() => onUpgradePro?.()}
					class="w-full px-4 py-2.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-white font-medium cursor-pointer transition-colors"
				>
					Upgrade ke Pro untuk Top-Up
				</button>
			</div>
		{:else if wallet?.proIsUnlimited}
			<div class="rounded-xl border border-[#D1E0D3] bg-[#EEF5F0] p-4 space-y-2 text-xs text-[#166534]">
				<p class="font-semibold">Tidak Memerlukan Top-Up Kredit</p>
				<p class="leading-relaxed">
					Akun Anda berada dalam mode <strong>Pro Unlimited</strong> yang dikelola Admin. Seluruh model AI Pro serta fitur baca foto struk &amp; pesan suara berjalan tanpa batas kuota saldo.
				</p>
			</div>
		{:else}
			<div class="grid grid-cols-2 gap-2.5">
				{#each topupPackages as pkg (pkg.packageCode)}
					{@const isSelected = selectedPkg?.packageCode === pkg.packageCode}
					<button
						type="button"
						onclick={() => (selectedPkgCode = pkg.packageCode)}
						class="text-left p-3 rounded-xl border transition-colors cursor-pointer {isSelected
							? 'border-[#16A34A] bg-[#EEF5F0] ring-1 ring-[#16A34A]'
							: 'border-[#E5E5DF] hover:border-[#D1D5DB] bg-white'}"
					>
						<div class="flex items-center justify-between gap-1">
							<span class="text-sm font-semibold text-[#1F2421] font-mono">${pkg.basePriceUsd.toFixed(0)}</span>
							{#if pkg.bonusUsd > 0}
								<span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">+${pkg.bonusUsd.toFixed(2)}</span>
							{/if}
						</div>
						<div class="text-xs font-medium text-[#1F2421] mt-1">
							Rp {pkg.priceIdr.toLocaleString('id-ID')}
						</div>
						<div class="text-[10px] text-[#6B726D] font-mono mt-0.5">
							Dapat ${pkg.creditUsdAmount.toFixed(2)} · {pkg.durationDays} hr
						</div>
					</button>
				{/each}
			</div>

			{#if selectedPkg}
				<div class="text-xs text-[#4B5563] space-y-1 font-mono bg-[#FAF9F6] border border-[#E5E5DF] rounded-xl p-3">
					<div>Dipilih: <strong>{selectedPkg.displayName}</strong> — Rp {selectedPkg.priceIdr.toLocaleString('id-ID')}</div>
					{#if selectedPkg.allowedPaymentChannels}
						<div class="text-amber-700">Catatan paket $3: pembayaran via QRIS / E-Wallet (bebas biaya VA bank).</div>
					{/if}
				</div>
			{/if}
		{/if}
	</div>

	{#if wallet?.isPro && !wallet?.proIsUnlimited && selectedPkg}
		<div class="pt-1">
			<button
				type="button"
				disabled={busyOrder}
				onclick={() => onBuyTopup?.(selectedPkg.packageCode)}
				class="w-full px-4 py-2.5 text-xs font-medium rounded-lg bg-[#111111] hover:bg-gray-800 text-white transition-colors cursor-pointer disabled:opacity-50"
			>
				{busyOrder ? 'Membuat Pesanan...' : `Beli Top-Up Rp ${selectedPkg.priceIdr.toLocaleString('id-ID')}`}
			</button>
		</div>
	{/if}
</div>
