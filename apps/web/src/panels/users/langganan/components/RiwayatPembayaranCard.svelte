<script lang="ts">
	import type { CreditLedgerItem, PaymentHistoryItem } from '../langganan.types';

	interface Props {
		payments?: PaymentHistoryItem[];
		ledger?: CreditLedgerItem[];
		loading?: boolean;
		onViewReceipt?: (item: PaymentHistoryItem) => void;
	}

	let { payments = [], ledger = [], loading = false, onViewReceipt }: Props = $props();
	let activeTab = $state<'payments' | 'ledger'>('payments');

	function formatDate(iso: string): string {
		return new Date(iso).toLocaleString('id-ID', {
			day: '2-digit',
			month: 'short',
			year: 'numeric',
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	function formatStatus(status: string): string {
		if (status === 'settlement' || status === 'capture') return 'Berhasil';
		if (status === 'pending') return 'Menunggu';
		if (status === 'expire') return 'Kedaluwarsa';
		if (status === 'cancel' || status === 'deny') return 'Dibatalkan';
		return status;
	}
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-4">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h2 class="text-base sm:text-lg font-semibold text-[#1F2421]">
			Riwayat Pembayaran Midtrans &amp; Mutasi Kredit USD
		</h2>
		<div class="inline-flex rounded-xl border border-[#E5E5DF] p-1 bg-gray-50 text-xs">
			<button
				type="button"
				onclick={() => (activeTab = 'payments')}
				class="px-3 py-1 rounded-lg cursor-pointer transition-colors {activeTab === 'payments'
					? 'bg-white text-[#1F2421] font-semibold shadow-2xs'
					: 'text-[#6B726D] hover:text-[#1F2421]'}"
			>
				Pembayaran ({payments.length})
			</button>
			<button
				type="button"
				onclick={() => (activeTab = 'ledger')}
				class="px-3 py-1 rounded-lg cursor-pointer transition-colors {activeTab === 'ledger'
					? 'bg-white text-[#1F2421] font-semibold shadow-2xs'
					: 'text-[#6B726D] hover:text-[#1F2421]'}"
			>
				Mutasi Kredit ({ledger.length})
			</button>
		</div>
	</div>

	{#if loading}
		<p class="text-xs font-mono text-[#6B726D]">Memuat riwayat...</p>
	{:else if activeTab === 'payments'}
		{#if payments.length === 0}
			<p class="text-xs font-mono text-[#6B726D] py-4">Belum ada riwayat checkout Midtrans pada akun ini.</p>
		{:else}
			<div class="overflow-x-auto">
				<table class="w-full text-left font-mono text-xs">
					<thead>
						<tr class="text-[#374151] border-b border-[#E5E5DF]">
							<th class="py-2.5 pr-4 font-normal">Order ID</th>
							<th class="py-2.5 px-4 font-normal">Produk</th>
							<th class="py-2.5 px-4 font-normal">Tanggal</th>
							<th class="py-2.5 px-4 font-normal">Nominal (IDR)</th>
							<th class="py-2.5 pl-4 font-normal">Status</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-[#F3F3EE]">
						{#each payments as item (item.id)}
							<tr class="hover:bg-[#FAF9F6] transition-colors">
								<td class="py-3 pr-4 text-[#1F2421] font-semibold">{item.orderId}</td>
								<td class="py-3 px-4 text-[#4B5563]">
									{item.productType === 'topup'
										? `Top-Up (${item.packageCode || '-'})`
										: `Pro (${item.billingPeriod || 'monthly'})`}
									{#if item.basePriceUsd}
										· ${item.basePriceUsd.toFixed(2)}
									{/if}
								</td>
								<td class="py-3 px-4 text-[#4B5563]">{formatDate(item.createdAt)}</td>
								<td class="py-3 px-4 text-[#1F2421]">Rp {item.grossAmountIdr.toLocaleString('id-ID')}</td>
								<td class="py-3 pl-4">
									<button
										type="button"
										onclick={() => onViewReceipt?.(item)}
										class="text-[#374151] hover:text-[#16A34A] flex items-center gap-1 transition-colors cursor-pointer"
									>
										<span>{formatStatus(item.status)}</span>
										<span>·</span>
										<span class="inline-flex items-center gap-0.5">
											<span>Detail</span>
											<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
												<line x1="7" y1="17" x2="17" y2="7" />
												<polyline points="7 7 17 7 17 17" />
											</svg>
										</span>
									</button>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	{:else if ledger.length === 0}
		<p class="text-xs font-mono text-[#6B726D] py-4">Belum ada mutasi pemakaian atau pengisian kredit AI USD.</p>
	{:else}
		<div class="overflow-x-auto">
			<table class="w-full text-left font-mono text-xs">
				<thead>
					<tr class="text-[#374151] border-b border-[#E5E5DF]">
						<th class="py-2.5 pr-4 font-normal">Waktu</th>
						<th class="py-2.5 px-4 font-normal">Keterangan</th>
						<th class="py-2.5 px-4 font-normal text-right">Nominal (USD)</th>
						<th class="py-2.5 pl-4 font-normal text-right">Saldo Akhir</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-[#F3F3EE]">
					{#each ledger as row (row.id)}
						<tr class="hover:bg-[#FAF9F6] transition-colors">
							<td class="py-2.5 pr-4 text-[#4B5563] whitespace-nowrap">{formatDate(row.createdAt)}</td>
							<td class="py-2.5 px-4 text-[#1F2421]">{row.description}</td>
							<td class="py-2.5 px-4 text-right whitespace-nowrap {row.amountUsd >= 0 ? 'text-emerald-700 font-semibold' : 'text-rose-700'}">
								{row.amountUsd >= 0 ? '+' : '-'}${Math.abs(row.amountUsd).toFixed(6)}
							</td>
							<td class="py-2.5 pl-4 text-right text-[#1F2421] whitespace-nowrap">
								${row.balanceAfterUsd.toFixed(4)}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}

	<p class="text-xs text-[#6B726D] font-mono pt-1">
		Catatan langganan &amp; kredit AI terpisah sepenuhnya dari jurnal pembukuan usaha (SAK EMKM).
	</p>
</div>
