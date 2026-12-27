<script lang="ts">
	import type { CashBookItem } from '../keuangan.types';

	interface Props {
		items?: CashBookItem[];
		finalCashBalance?: number;
	}

	let { items = [], finalCashBalance = 0 }: Props = $props();

	function formatRupiah(val: number): string {
		return `Rp ${Math.round(val).toLocaleString('id-ID')}`;
	}
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-4 shadow-xs">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<div>
			<h2 class="text-base sm:text-lg font-inter font-medium text-[#1F2421]">Buku Kas &amp; Bank</h2>
			<p class="text-xs font-inter text-[#6B726D]">{items.length} mutasi kas pada periode terpilih</p>
		</div>
		<span class="px-3 py-1 rounded-full text-xs font-semibold bg-[#EAEFE9] text-[#1D5E37] border border-[#D1E0D3]">
			Saldo Kas &amp; Bank: {formatRupiah(finalCashBalance)}
		</span>
	</div>

	{#if items.length === 0}
		<div class="py-6 text-center text-xs text-[#6B726D]">Belum ada mutasi akun kas/bank pada periode ini.</div>
	{:else}
		<div class="overflow-x-auto border-t border-[#E5E5DF] pt-2">
			<table class="w-full text-left text-xs font-inter">
				<thead class="text-[#6B726D] border-b border-[#E5E5DF]">
					<tr>
						<th class="py-2.5 px-3 font-normal">Tanggal</th>
						<th class="py-2.5 px-3 font-normal">Ref</th>
						<th class="py-2.5 px-3 font-normal">Keterangan</th>
						<th class="py-2.5 px-3 font-normal">Jenis</th>
						<th class="py-2.5 px-3 font-normal text-right">Nominal</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-[#F3F3EE]">
					{#each items as item (item.id)}
						<tr class="hover:bg-[#FAF9F6]">
							<td class="py-2.5 px-3 font-mono">{item.date}</td>
							<td class="py-2.5 px-3 font-mono text-[#6B726D]">{item.refCode || '-'}</td>
							<td class="py-2.5 px-3 font-medium text-[#1F2421]">{item.description}</td>
							<td class="py-2.5 px-3">
								<span class="px-2 py-0.5 rounded-full text-[11px] {item.type === 'masuk' ? 'bg-[#EAEFE9] text-[#1D5E37]' : 'bg-red-50 text-red-700'}">
									{item.type === 'masuk' ? 'Kas Masuk' : 'Kas Keluar'}
								</span>
							</td>
							<td class="py-2.5 px-3 text-right font-mono font-medium">{formatRupiah(item.amount)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>
