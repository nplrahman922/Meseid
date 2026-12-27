<script lang="ts">
	import { settleSubledger } from '../keuangan-api.service';
	import type { SubledgerRecord } from '../keuangan.types';

	interface Props {
		items: SubledgerRecord[];
		loading?: boolean;
		onMutated: (msg: string) => Promise<void> | void;
	}

	let { items = [], loading = false, onMutated }: Props = $props();

	let activeItem = $state<SubledgerRecord | null>(null);
	let mode = $state<'settle' | 'due_date' | null>(null);
	let settleAmount = $state(0);
	let dueDateVal = $state('');
	let busy = $state(false);
	let errMsg = $state('');

	function formatRupiah(val: number): string {
		return `Rp ${Math.round(val).toLocaleString('id-ID')}`;
	}

	function openSettle(item: SubledgerRecord) {
		activeItem = item;
		mode = 'settle';
		settleAmount = item.outstanding_amount;
		errMsg = '';
	}

	function openDueDate(item: SubledgerRecord) {
		activeItem = item;
		mode = 'due_date';
		dueDateVal = item.due_date || new Date().toISOString().slice(0, 10);
		errMsg = '';
	}

	async function handleSubmit() {
		if (!activeItem || !mode) return;
		busy = true;
		errMsg = '';
		try {
			if (mode === 'settle') {
				await settleSubledger({
					subledgerId: activeItem.subledger_id,
					amount: Number(settleAmount),
					notes: `Pelunasan ${activeItem.party_name} via Dashboard`,
				});
				await onMutated(`Pembayaran ${activeItem.journal_number} sebesar ${formatRupiah(settleAmount)} tercatat.`);
			} else {
				await settleSubledger({
					subledgerId: activeItem.subledger_id,
					dueDate: dueDateVal,
				});
				await onMutated(`Jatuh tempo ${activeItem.journal_number} diperbarui ke ${dueDateVal}.`);
			}
			activeItem = null;
			mode = null;
		} catch (e: any) {
			errMsg = e?.message || 'Gagal memproses data utang atau piutang.';
		} finally {
			busy = false;
		}
	}
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-5 shadow-xs">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<h2 class="text-base sm:text-lg font-inter font-medium text-[#1F2421]">
			Utang Usaha &amp; Piutang Pelanggan
		</h2>
		<span class="text-xs text-[#6B726D]">{items.length} catatan transaksi</span>
	</div>

	{#if loading}
		<div class="py-6 text-center text-xs text-[#6B726D]">Memuat catatan utang &amp; piutang...</div>
	{:else if items.length === 0}
		<div class="py-6 text-center text-xs text-[#6B726D]">Belum ada catatan utang maupun piutang.</div>
	{:else}
		<div class="overflow-x-auto border-t border-[#E5E5DF] pt-2">
			<table class="w-full text-left text-xs font-inter">
				<thead class="text-[#6B726D] border-b border-[#E5E5DF]">
					<tr>
						<th class="py-2.5 px-2 font-normal">Jenis</th>
						<th class="py-2.5 px-2 font-normal">Pihak &amp; Ref</th>
						<th class="py-2.5 px-2 font-normal">Jatuh Tempo</th>
						<th class="py-2.5 px-2 font-normal text-right">Sisa Belum Lunas</th>
						<th class="py-2.5 px-2 font-normal">Status</th>
						<th class="py-2.5 px-2 font-normal text-right">Aksi</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-[#F3F3EE]">
					{#each items as item (item.subledger_id)}
						<tr class="hover:bg-[#FAF9F6]">
							<td class="py-3 px-2 font-medium text-[#1F2421]">
								{item.direction === 'payable' ? 'Utang Usaha' : 'Piutang'}
							</td>
							<td class="py-3 px-2">
								<div class="font-medium text-[#1F2421]">{item.party_name}</div>
								<div class="text-[11px] font-mono text-[#6B726D]">{item.journal_number} · {item.description}</div>
							</td>
							<td class="py-3 px-2 font-mono text-[#4B5563]">
								{item.due_date || '-'}
							</td>
							<td class="py-3 px-2 text-right font-mono font-medium text-[#1F2421]">
								{formatRupiah(item.outstanding_amount)}
							</td>
							<td class="py-3 px-2">
								<span class="px-2 py-0.5 rounded-full text-[11px] font-medium {item.status === 'paid' ? 'bg-[#EAEFE9] text-[#1D5E37]' : 'bg-amber-100 text-amber-800'}">
									{item.status}
								</span>
							</td>
							<td class="py-3 px-2 text-right space-x-2 whitespace-nowrap">
								<button type="button" onclick={() => openDueDate(item)} class="text-[#374151] hover:underline cursor-pointer">Ubah Tempo</button>
								{#if item.status !== 'paid' && item.status !== 'voided' && item.outstanding_amount > 0}
									<button type="button" onclick={() => openSettle(item)} class="text-[#16A34A] font-medium hover:underline cursor-pointer">Lunasi / Cicil</button>
								{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>

{#if activeItem && mode}
	<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
		<div class="bg-white rounded-2xl border border-[#E5E5DF] w-full max-w-md p-5 space-y-4 shadow-xl">
			<h3 class="text-sm font-semibold text-[#1F2421]">
				{mode === 'settle' ? `Pelunasan / Cicilan — ${activeItem.party_name}` : `Ubah Jatuh Tempo — ${activeItem.party_name}`}
			</h3>
			{#if errMsg}
				<div class="text-xs text-red-700 bg-red-50 border border-red-200 p-2 rounded-lg">{errMsg}</div>
			{/if}
			{#if mode === 'settle'}
				<label class="block space-y-1 text-xs">
					<span class="font-medium text-[#1F2421]">Nominal Pembayaran (maks {formatRupiah(activeItem.outstanding_amount)})</span>
					<input type="number" min="1" max={activeItem.outstanding_amount} bind:value={settleAmount} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg" />
				</label>
			{:else}
				<label class="block space-y-1 text-xs">
					<span class="font-medium text-[#1F2421]">Tanggal Jatuh Tempo Baru</span>
					<input type="date" bind:value={dueDateVal} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg" />
				</label>
			{/if}
			<div class="flex justify-end gap-2">
				<button type="button" onclick={() => { activeItem = null; mode = null; }} class="px-3.5 py-1.5 text-xs border border-[#D1D5DB] rounded-lg cursor-pointer">Batal</button>
				<button type="button" disabled={busy} onclick={handleSubmit} class="px-3.5 py-1.5 text-xs font-medium text-white bg-[#16A34A] rounded-lg cursor-pointer disabled:opacity-50">
					{busy ? 'Menyimpan...' : 'Simpan'}
				</button>
			</div>
		</div>
	</div>
{/if}
