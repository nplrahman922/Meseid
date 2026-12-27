<script lang="ts">
	import type { AdminPaymentsListResponse } from '../kuota-paket.types';
	import { formatDateTimeWib } from '../../daftar-owner/daftar-owner-api.service';
	import { formatIdr, formatUsd } from '../../ringkasan/ringkasan-api.service';

	interface Props {
		payments: AdminPaymentsListResponse | null;
		statusFilter: string;
		searchInput: string;
		loading?: boolean;
		reconcilingOrderId?: string | null;
		onStatusChange: (status: string) => void;
		onSearchInput: (val: string) => void;
		onPageChange: (page: number) => void;
		onReconcile: (orderId: string) => void;
	}

	let {
		payments,
		statusFilter,
		searchInput,
		loading = false,
		reconcilingOrderId = null,
		onStatusChange,
		onSearchInput,
		onPageChange,
		onReconcile
	}: Props = $props();

	function badgeClass(status: string): string {
		if (status === 'settlement' || status === 'capture') {
			return 'bg-[#E9EFEA] text-[#1B4332] border-[#1B4332]/30';
		}
		if (status === 'pending') return 'bg-amber-50 text-amber-800 border-amber-200';
		return 'bg-red-50 text-red-700 border-red-200';
	}
</script>

<section class="rounded-2xl bg-white border border-[#E4E6E2] shadow-2xs overflow-hidden space-y-4">
	<div class="px-5 pt-5 space-y-3">
		<div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
			<div>
				<h2 class="text-sm font-inter font-semibold text-[#1F2421]">
					4. Monitor Transaksi & Rekonsiliasi Midtrans
				</h2>
				<p class="text-xs font-inter text-[#6B726D] mt-0.5">
					Pantau seluruh transaksi langganan & top-up lintas tenant. Gunakan <strong>Sinkron Midtrans</strong> pada order pending jika webhook sempat tertunda.
				</p>
			</div>

			{#if payments?.summary}
				<div class="flex flex-wrap items-center gap-1.5 text-[11px] font-inter shrink-0">
					<span class="px-2.5 py-1 rounded-lg bg-[#E9EFEA] text-[#1B4332] border border-[#D5E2D9] font-semibold whitespace-nowrap">
						Lunas: {formatIdr(payments.summary.totalPaidIdr)} ({payments.summary.paidOrders})
					</span>
					<span class="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-medium whitespace-nowrap">
						Pending: {payments.summary.pendingOrders}
					</span>
					<span class="px-2.5 py-1 rounded-lg bg-[#F4F5F3] text-[#4B5563] border border-[#E4E6E2] whitespace-nowrap">
						Gagal/Exp: {payments.summary.failedOrders}
					</span>
				</div>
			{/if}
		</div>

		<div class="flex flex-col sm:flex-row gap-2.5">
			<div class="relative flex-1">
				<svg class="w-4 h-4 text-[#8A918C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<circle cx="11" cy="11" r="8" />
					<line x1="21" y1="21" x2="16.65" y2="16.65" />
				</svg>
				<input
					type="search"
					value={searchInput}
					oninput={(e) => onSearchInput(e.currentTarget.value)}
					placeholder="Cari Order ID, nama bisnis, atau email..."
					class="w-full pl-9 pr-3 py-2 text-xs font-inter text-[#111827] placeholder:text-[#8A918C] bg-[#F7F8F6] border border-[#E4E6E2] rounded-xl focus:bg-white focus:outline-none focus:border-[#1B4332] focus:ring-2 focus:ring-[#1B4332]/15"
				/>
			</div>
			<select
				aria-label="Filter status transaksi Midtrans"
				value={statusFilter}
				onchange={(e) => onStatusChange(e.currentTarget.value)}
				class="px-3 py-2 text-xs font-inter text-[#111827] bg-white border border-[#E4E6E2] rounded-xl focus:outline-none focus:border-[#1B4332] cursor-pointer sm:w-48"
			>
				<option value="all">Semua Status</option>
				<option value="paid">Lunas (Settlement / Capture)</option>
				<option value="pending">Pending</option>
				<option value="expire">Expired</option>
				<option value="cancel">Cancel</option>
				<option value="deny">Deny</option>
			</select>
		</div>
	</div>

	<div class="overflow-x-auto border-t border-[#E4E6E2]">
		<table class="w-full text-left border-collapse min-w-[840px] text-xs font-inter">
			<thead>
				<tr class="border-b border-[#E4E6E2] bg-[#F7F8F6] text-[11px] uppercase tracking-wider text-[#6B726D]">
					<th class="py-3 px-4 font-medium">Order ID & Waktu</th>
					<th class="py-3 px-3 font-medium">Tenant</th>
					<th class="py-3 px-3 font-medium">Jenis & Mode</th>
					<th class="py-3 px-3 font-medium text-right">Nominal</th>
					<th class="py-3 px-3 font-medium text-center">Status</th>
					<th class="py-3 px-4 font-medium text-right">Aksi</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-[#F4F5F3]">
				{#if loading && (!payments || payments.items.length === 0)}
					<tr class="animate-pulse">
						<td colspan="6" class="py-5 px-4"><div class="h-4 w-full bg-[#F4F5F3] rounded"></div></td>
					</tr>
				{:else if !payments || payments.items.length === 0}
					<tr>
						<td colspan="6" class="py-10 px-4 text-center text-sm text-[#6B726D]">
							Tidak ada transaksi Midtrans yang cocok dengan filter ini.
						</td>
					</tr>
				{:else}
					{#each payments.items as row (row.id)}
						<tr class="hover:bg-[#F7F8F6]">
							<td class="py-3 px-4 align-top">
								<div class="font-mono font-medium text-[#1F2421]">{row.orderId}</div>
								<div class="text-[10px] text-[#6B726D] mt-0.5">{formatDateTimeWib(row.createdAt)}</div>
							</td>
							<td class="py-3 px-3 align-top">
								<div class="font-medium text-[#1F2421]">{row.businessName}</div>
								<div class="text-[10px] text-[#6B726D]">{row.email}</div>
							</td>
							<td class="py-3 px-3 align-top">
								<div class="capitalize font-medium text-[#1F2421]">{row.productType}</div>
								<div class="text-[10px] text-[#6B726D]">
									{row.pricingMode === 'manual' ? 'Manual IDR' : 'Auto FX'}
									{#if row.paymentType}
										· {row.paymentType}
									{/if}
								</div>
							</td>
							<td class="py-3 px-3 align-top text-right">
								<div class="font-semibold text-[#1F2421]">{formatIdr(row.grossAmountIdr)}</div>
								{#if row.basePriceUsd !== null}
									<div class="text-[10px] text-[#6B726D]">{formatUsd(row.basePriceUsd, 2)}</div>
								{/if}
							</td>
							<td class="py-3 px-3 align-top text-center">
								<span class="inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium border {badgeClass(row.status)}">
									{row.status}
								</span>
							</td>
							<td class="py-3 px-4 align-top text-right">
								{#if row.status === 'pending'}
									<button
										type="button"
										disabled={reconcilingOrderId === row.orderId}
										onclick={() => onReconcile(row.orderId)}
										class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#E9EFEA] text-[#1B4332] border border-[#D5E2D9] hover:bg-[#DCE7DF] text-[11px] font-medium cursor-pointer disabled:opacity-50 transition-colors whitespace-nowrap"
									>
										<svg class="w-3.5 h-3.5 shrink-0 {reconcilingOrderId === row.orderId ? 'animate-spin' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
											<path d="M21 12a9 9 0 1 1-2.64-6.36" />
											<polyline points="21 3 21 9 15 9" />
										</svg>
										<span>{reconcilingOrderId === row.orderId ? 'Menyinkron...' : 'Sinkron Midtrans'}</span>
									</button>
								{:else}
									<span class="text-[11px] text-[#8A918C]">Final</span>
								{/if}
							</td>
						</tr>
					{/each}
				{/if}
			</tbody>
		</table>
	</div>

	{#if payments && payments.pagination.totalPages > 1}
		<footer class="flex items-center justify-between px-4 py-3 border-t border-[#E4E6E2] bg-[#F7F8F6] text-xs font-inter text-[#4B5563]">
			<span>Total {payments.pagination.total} transaksi</span>
			<div class="flex items-center gap-2">
				<button
					type="button"
					disabled={loading || payments.pagination.page <= 1}
					onclick={() => onPageChange(payments.pagination.page - 1)}
					class="px-3 py-1 rounded-lg bg-white border border-[#E4E6E2] disabled:opacity-45 cursor-pointer"
				>
					Sebelumnya
				</button>
				<span>Hal {payments.pagination.page} / {payments.pagination.totalPages}</span>
				<button
					type="button"
					disabled={loading || payments.pagination.page >= payments.pagination.totalPages}
					onclick={() => onPageChange(payments.pagination.page + 1)}
					class="px-3 py-1 rounded-lg bg-white border border-[#E4E6E2] disabled:opacity-45 cursor-pointer"
				>
					Berikutnya
				</button>
			</div>
		</footer>
	{/if}
</section>
