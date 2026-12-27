<script lang="ts">
	import { updateTaxNtpn } from '../keuangan-api.service';
	import type { TaxSummaryData } from '../keuangan.types';

	interface Props {
		taxSummary: TaxSummaryData | null;
		loading?: boolean;
		onMutated: (msg: string) => Promise<void> | void;
	}

	let { taxSummary = null, loading = false, onMutated }: Props = $props();

	let editMonth = $state<TaxSummaryData['months'][number] | null>(null);
	let paymentStatus = $state<'unpaid' | 'paid' | 'exempt_under_500m'>('paid');
	let ntpnCode = $state('');
	let paidAmount = $state(0);
	let busy = $state(false);
	let errMsg = $state('');

	function fmtRp(n?: number | null): string {
		return `Rp ${Math.round(Number(n || 0)).toLocaleString('id-ID')}`;
	}

	function openEdit(m: TaxSummaryData['months'][number]) {
		editMonth = m;
		paymentStatus = m.payment_status;
		ntpnCode = m.ntpn_code || '';
		paidAmount = m.paid_amount ?? m.estimated_pph_final;
		errMsg = '';
	}

	async function handleSave() {
		if (!editMonth || !taxSummary) return;
		if (paymentStatus === 'paid' && !ntpnCode.trim()) {
			errMsg = 'Nomor NTPN wajib diisi saat status = Sudah Setor (paid).';
			return;
		}
		busy = true;
		errMsg = '';
		try {
			await updateTaxNtpn({
				taxYear: taxSummary.taxYear,
				monthNo: editMonth.month_no,
				paymentStatus,
				ntpnCode: ntpnCode.trim() || null,
				paidAmount: paymentStatus === 'paid' ? Number(paidAmount) : null,
				paidAt: paymentStatus === 'paid' ? new Date().toISOString().slice(0, 10) : null,
			});
			await onMutated(`Status pajak Masa ${editMonth.month_no}/${taxSummary.taxYear} diperbarui.`);
			editMonth = null;
		} catch (e: any) {
			errMsg = e?.message || 'Gagal memperbarui NTPN.';
		} finally {
			busy = false;
		}
	}
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-4">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<div>
			<h2 class="text-base sm:text-lg font-semibold text-[#1F2421]">
				Helper SPT Tahunan UMKM (PP 55/2022 · 0,5%)
			</h2>
			<p class="text-xs text-[#6B726D]">
				Estimasi PPh Final setelah batas bebas pajak omzet Rp 500 jt/tahun &amp; pencatatan NTPN setor bulanan.
			</p>
		</div>
		{#if taxSummary}
			<span class="px-2.5 py-1 rounded-full text-xs bg-[#EAEFE9] text-[#1D5E37] border border-[#D1E0D3]">
				Tahun Pajak {taxSummary.taxYear} · Estimasi PPh: {fmtRp(taxSummary.totals.totalEstimatedPph)}
			</span>
		{/if}
	</div>

	{#if loading}
		<div class="py-6 text-center text-xs text-[#6B726D]">Memuat rekap pajak PP 55...</div>
	{:else if !taxSummary}
		<div class="py-6 text-center text-xs text-[#6B726D]">Data Helper SPT belum tersedia.</div>
	{:else}
		<div class="overflow-x-auto border-t border-[#E5E5DF] pt-2">
			<table class="w-full text-left text-xs">
				<thead class="text-[#6B726D] border-b border-[#E5E5DF]">
					<tr>
						<th class="py-2.5 px-2 font-normal">Masa</th>
						<th class="py-2.5 px-2 font-normal text-right">Omzet Bruto</th>
						<th class="py-2.5 px-2 font-normal text-right">Kumulatif Tahun</th>
						<th class="py-2.5 px-2 font-normal text-right">PPh 0,5%</th>
						<th class="py-2.5 px-2 font-normal">Status Setor / NTPN</th>
						<th class="py-2.5 px-2 font-normal text-right">Aksi</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-[#F3F3EE]">
					{#each taxSummary.months as m (m.month_no)}
						<tr class="hover:bg-[#FAF9F6]">
							<td class="py-2.5 px-2 font-mono font-medium">Bulan {m.month_no}</td>
							<td class="py-2.5 px-2 text-right font-mono">{fmtRp(m.gross_revenue)}</td>
							<td class="py-2.5 px-2 text-right font-mono text-[#6B726D]">{fmtRp(m.cumulative_gross_revenue)}</td>
							<td class="py-2.5 px-2 text-right font-mono font-medium">{fmtRp(m.estimated_pph_final)}</td>
							<td class="py-2.5 px-2">
								{#if m.payment_status === 'paid'}
									<span class="px-2 py-0.5 rounded-full text-[11px] bg-[#EAEFE9] text-[#1D5E37]">Lunas · {m.ntpn_code}</span>
								{:else if m.payment_status === 'exempt_under_500m'}
									<span class="px-2 py-0.5 rounded-full text-[11px] bg-gray-100 text-gray-700">Bebas &le; 500 Jt</span>
								{:else}
									<span class="px-2 py-0.5 rounded-full text-[11px] bg-amber-100 text-amber-800">Belum Setor</span>
								{/if}
							</td>
							<td class="py-2.5 px-2 text-right">
								<button type="button" onclick={() => openEdit(m)} class="text-blue-600 hover:underline cursor-pointer">Catat NTPN</button>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>

{#if editMonth}
	<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
		<div class="bg-white rounded-2xl border border-[#E5E5DF] w-full max-w-md p-5 space-y-4 shadow-xl">
			<h3 class="text-sm font-semibold text-[#1F2421]">Catat Setoran NTPN — Masa {editMonth.month_no}</h3>
			{#if errMsg}
				<div class="text-xs text-red-700 bg-red-50 border border-red-200 p-2 rounded-lg">{errMsg}</div>
			{/if}
			<div class="space-y-3 text-xs">
				<label class="block space-y-1">
					<span class="font-medium text-[#1F2421]">Status Setor</span>
					<select bind:value={paymentStatus} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg bg-white">
						<option value="paid">Sudah Setor (Paid)</option>
						<option value="unpaid">Belum Setor (Unpaid)</option>
						<option value="exempt_under_500m">Bebas Pajak Omzet &le; 500 Jt</option>
					</select>
				</label>
				{#if paymentStatus === 'paid'}
					<label class="block space-y-1">
						<span class="font-medium text-[#1F2421]">Kode NTPN (16 karakter) *</span>
						<input bind:value={ntpnCode} placeholder="Contoh: NTPN202611000123" class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg font-mono" />
					</label>
					<label class="block space-y-1">
						<span class="font-medium text-[#1F2421]">Nominal Disetor (Rp)</span>
						<input type="number" min="0" bind:value={paidAmount} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg" />
					</label>
				{/if}
			</div>
			<div class="flex justify-end gap-2">
				<button type="button" onclick={() => (editMonth = null)} class="px-3.5 py-1.5 text-xs border border-[#D1D5DB] rounded-lg cursor-pointer">Batal</button>
				<button type="button" disabled={busy} onclick={handleSave} class="px-3.5 py-1.5 text-xs font-medium text-white bg-[#16A34A] rounded-lg cursor-pointer disabled:opacity-50">
					{busy ? 'Menyimpan...' : 'Simpan NTPN'}
				</button>
			</div>
		</div>
	</div>
{/if}
