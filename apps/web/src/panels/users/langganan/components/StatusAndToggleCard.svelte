<script lang="ts">
	import type { BillingSummaryData } from '../langganan.types';

	interface Props {
		summary?: BillingSummaryData | null;
	}

	let { summary = null }: Props = $props();

	let statusBadgeText = $derived.by(() => {
		if (!summary) return 'Paket saat ini · Memuat...';
		if (summary.wallet.isPro && summary.wallet.proIsUnlimited) return 'Paket saat ini · Pro Unlimited';
		if (summary.wallet.isPro) return 'Paket saat ini · Pro Saldo';
		if (summary.wallet.isProExpired) return 'Paket saat ini · Pro Kedaluwarsa';
		return 'Paket saat ini · Gratis';
	});

	let statusDescription = $derived.by(() => {
		if (!summary) return 'Mengambil status langganan dan dompet kredit AI...';
		if (summary.wallet.isPro && summary.wallet.proIsUnlimited) {
			return 'Akses penuh seluruh model AI Pro, baca foto & suara, serta Pembukuan & Dokumen Otomatis tanpa pemotongan saldo.';
		}
		if (summary.wallet.isPro && summary.subscription.currentPeriodEnd) {
			const endStr = new Date(summary.subscription.currentPeriodEnd).toLocaleDateString('id-ID', {
				day: 'numeric',
				month: 'short',
				year: 'numeric'
			});
			return `Aktif hingga ${endStr} · Termasuk jatah $2.00/bln + Pembukuan SAK EMKM & Dokumen.`;
		}
		if (summary.wallet.isPro) {
			return 'Pro Aktif · Termasuk jatah $2.00/bln + Pembukuan SAK EMKM & Dokumen.';
		}
		if (summary.wallet.freeIsUnlimited) {
			return summary.wallet.freePromoLabel || 'Promo Unlimited kuota AI sedang aktif untuk akun Gratis.';
		}
		return 'Berlaku selamanya · Kuota harian reset 00:00 & mingguan reset Senin 00:00.';
	});
</script>

<div class="space-y-3">
	<div class="flex flex-wrap items-center justify-between gap-2.5 text-xs font-mono text-[#374151]">
		<div class="flex flex-wrap items-center gap-2">
			<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#D1D5DB] font-medium text-[#111111]">
				<span
					class="w-2 h-2 rounded-full {summary?.wallet.isPro
						? 'bg-[#16A34A]'
						: summary?.wallet.isProExpired
							? 'bg-amber-500'
							: 'bg-gray-400'}"
				></span>
				{statusBadgeText}
			</span>
			{#if summary?.wallet.freeIsUnlimited && !summary?.wallet.isPro}
				<span class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 font-semibold">
					Promo Unlimited Aktif
				</span>
			{/if}
			<span class="text-[#6B7280] font-inter">{statusDescription}</span>
		</div>

		{#if summary?.fx}
			<span class="px-2.5 py-1 rounded-full bg-white border border-[#E5E7EB] text-[11px] text-[#6B7280]">
				1 USD ≈ Rp {summary.fx.appliedRateIdr.toLocaleString('id-ID')}
			</span>
		{/if}
	</div>

	{#if summary?.wallet.isPro && summary.wallet.creditExhausted && !summary.wallet.proIsUnlimited}
		<div class="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900 leading-relaxed">
			<strong>Saldo Kredit AI Pro $0.00:</strong> Model bot sementara dialihkan &amp; dikunci ke <strong>Nemotron Free</strong> agar tidak terjadi tagihan tambahan. <strong>Fitur Pembukuan &amp; Dokumen Pro tetap berjalan normal</strong>; lakukan Top-Up di kanan untuk membuka kembali pilihan AI Pro, baca foto struk, &amp; pesan suara.
		</div>
	{:else if !summary?.wallet.isPro && (summary?.wallet.topupFrozenUsd ?? 0) > 0}
		<div class="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900 leading-relaxed">
			<strong>Saldo Top-Up Tersimpan (Beku):</strong> Anda memiliki saldo top-up sebesar <strong>${summary?.wallet.topupFrozenUsd.toFixed(4)}</strong> yang dibekukan karena Paket Pro kedaluwarsa. Perpanjang Pro di bawah untuk langsung memakainya kembali.
		</div>
	{/if}
</div>
