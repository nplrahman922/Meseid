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

<div class="bg-white rounded-2xl border border-[#E5E7EB] p-5 sm:p-6 space-y-4 shadow-xs">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<div>
			<h2 class="text-base sm:text-lg font-intel font-medium text-[#111111]">Buku Kas &amp; Bank</h2>
			<p class="text-xs font-intel text-[#6B7280]">{items.length} mutasi kas pada periode terpilih</p>
		</div>
		<span class="px-3 py-1 rounded-full text-xs font-semibold bg-[#E8F9E6] text-[#0E6B2B] border border-[#C6F0C2]">
			Saldo Kas &amp; Bank: {formatRupiah(finalCashBalance)}
		</span>
	</div>

	{#if items.length === 0}
		<div class="py-6 text-center text-xs text-[#6B7280]">Belum ada mutasi akun kas/bank pada periode ini.</div>
	{:else}
		<div class="overflow-x-auto border-t border-[#E5E7EB] pt-2">
			<table class="w-full text-left text-xs font-intel">
				<thead class="text-[#6B7280] border-b border-[#E5E7EB]">
					<tr>
						<th class="py-2.5 px-3 font-normal">Tanggal</th>
						<th class="py-2.5 px-3 font-normal">Ref</th>
						<th class="py-2.5 px-3 font-normal">Keterangan</th>
						<th class="py-2.5 px-3 font-normal">Jenis</th>
						<th class="py-2.5 px-3 font-normal text-right">Nominal</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-[#F3F4F6]">
					{#each items as item (item.id)}
						<tr class="hover:bg-[#F9FAFB]">
							<td class="py-2.5 px-3 font-mono">{item.date}</td>
							<td class="py-2.5 px-3 font-mono text-[#6B7280]">{item.refCode || '-'}</td>
							<td class="py-2.5 px-3 font-medium text-[#111111]">{item.description}</td>
							<td class="py-2.5 px-3">
								<span class="px-2 py-0.5 rounded-full text-[11px] {item.type === 'masuk' ? 'bg-[#E8F9E6] text-[#0E6B2B]' : 'bg-red-50 text-red-700'}">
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
