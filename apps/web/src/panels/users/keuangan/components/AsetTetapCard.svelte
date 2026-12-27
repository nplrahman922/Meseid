<script lang="ts">
	import { upsertAsset } from '../keuangan-api.service';
	import type { FixedAssetRecord } from '../keuangan.types';

	interface Props {
		items: FixedAssetRecord[];
		loading?: boolean;
		onMutated: (msg: string) => Promise<void> | void;
	}

	let { items = [], loading = false, onMutated }: Props = $props();

	let showAdd = $state(false);
	let editingAsset = $state<FixedAssetRecord | null>(null);
	let assetName = $state('');
	let acquisitionDate = $state(new Date().toISOString().slice(0, 10));
	let acquisitionCost = $state(0);
	let residualValue = $state(0);
	let usefulLifeMonths = $state(48);
	let busy = $state(false);
	let errMsg = $state('');

	function fmtRp(n: number): string {
		return `Rp ${Math.round(Number(n || 0)).toLocaleString('id-ID')}`;
	}

	function openEdit(a: FixedAssetRecord) {
		editingAsset = a;
		showAdd = true;
		assetName = a.asset_name;
		acquisitionCost = a.acquisition_cost;
		residualValue = a.residual_value;
		usefulLifeMonths = a.useful_life_months;
		errMsg = '';
	}

	function openCreate() {
		editingAsset = null;
		showAdd = true;
		assetName = '';
		acquisitionDate = new Date().toISOString().slice(0, 10);
		acquisitionCost = 0;
		residualValue = 0;
		usefulLifeMonths = 48;
		errMsg = '';
	}

	async function handleSave() {
		errMsg = '';
		if (!assetName.trim() || Number(usefulLifeMonths) < 1) {
			errMsg = 'Nama aset dan umur manfaat (bulan) wajib valid.';
			return;
		}
		busy = true;
		try {
			if (editingAsset) {
				await upsertAsset({
					assetId: editingAsset.asset_id,
					assetName: assetName.trim(),
					residualValue: Number(residualValue),
					usefulLifeMonths: Number(usefulLifeMonths),
				});
				await onMutated(`Data aset ${editingAsset.asset_code} berhasil diperbarui.`);
			} else {
				await upsertAsset({
					assetName: assetName.trim(),
					acquisitionDate,
					acquisitionCost: Number(acquisitionCost),
					residualValue: Number(residualValue),
					usefulLifeMonths: Number(usefulLifeMonths),
					createPurchaseJournal: true,
					paymentMode: 'cash',
				});
				await onMutated('Aset tetap baru dicatat beserta jurnal perolehannya.');
			}
			showAdd = false;
		} catch (e: any) {
			errMsg = e?.message || 'Gagal menyimpan aset tetap.';
		} finally {
			busy = false;
		}
	}
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-4">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<div>
			<h2 class="text-base sm:text-lg font-semibold text-[#1F2421]">Daftar Aset Tetap &amp; Penyusutan Garis Lurus</h2>
			<p class="text-xs text-[#6B726D]">Nilai penyusutan bulanan &amp; nilai buku dihitung otomatis oleh sistem.</p>
		</div>
		<button type="button" onclick={openCreate} class="px-3.5 py-1.5 text-xs font-medium text-white bg-[#16A34A] hover:bg-[#1D5E37] rounded-lg cursor-pointer">
			+ Tambah Aset Tetap
		</button>
	</div>

	{#if loading}
		<div class="py-6 text-center text-xs text-[#6B726D]">Memuat aset tetap...</div>
	{:else if items.length === 0}
		<div class="py-6 text-center text-xs text-[#6B726D]">Belum ada aset tetap terdaftar.</div>
	{:else}
		<div class="overflow-x-auto border-t border-[#E5E5DF] pt-2">
			<table class="w-full text-left text-xs">
				<thead class="text-[#6B726D] border-b border-[#E5E5DF]">
					<tr>
						<th class="py-2.5 px-2 font-normal">Kode &amp; Nama Aset</th>
						<th class="py-2.5 px-2 font-normal">Perolehan</th>
						<th class="py-2.5 px-2 font-normal text-right">Harga Beli</th>
						<th class="py-2.5 px-2 font-normal text-right">Umur</th>
						<th class="py-2.5 px-2 font-normal text-right">Susut / Bln</th>
						<th class="py-2.5 px-2 font-normal text-right">Nilai Buku</th>
						<th class="py-2.5 px-2 font-normal text-right">Aksi</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-[#F3F3EE]">
					{#each items as a (a.asset_id)}
						<tr class="hover:bg-[#FAF9F6]">
							<td class="py-3 px-2">
								<div class="font-medium text-[#1F2421]">{a.asset_name}</div>
								<div class="text-[11px] font-mono text-[#6B726D]">{a.asset_code} · {a.status}</div>
							</td>
							<td class="py-3 px-2 font-mono text-[#4B5563]">{a.acquisition_date}</td>
							<td class="py-3 px-2 text-right font-mono">{fmtRp(a.acquisition_cost)}</td>
							<td class="py-3 px-2 text-right font-mono">{a.useful_life_months} bln</td>
							<td class="py-3 px-2 text-right font-mono">{fmtRp(a.monthly_depreciation)}</td>
							<td class="py-3 px-2 text-right font-mono font-semibold text-[#1F2421]">{fmtRp(a.book_value)}</td>
							<td class="py-3 px-2 text-right">
								<button type="button" onclick={() => openEdit(a)} class="text-blue-600 hover:underline cursor-pointer">Ubah Umur/Residu</button>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>

{#if showAdd}
	<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
		<div class="bg-white rounded-2xl border border-[#E5E5DF] w-full max-w-md p-5 space-y-4 shadow-xl">
			<h3 class="text-sm font-semibold text-[#1F2421]">
				{editingAsset ? `Ubah Aset (${editingAsset.asset_code})` : 'Tambah Aset Tetap Baru'}
			</h3>
			{#if errMsg}
				<div class="text-xs text-red-700 bg-red-50 border border-red-200 p-2 rounded-lg">{errMsg}</div>
			{/if}
			<div class="space-y-3 text-xs">
				<label class="block space-y-1">
					<span class="font-medium text-[#1F2421]">Nama Aset</span>
					<input bind:value={assetName} placeholder="Contoh: Mesin Kopi Espresso" class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg" />
				</label>
				{#if !editingAsset}
					<div class="grid grid-cols-2 gap-2">
						<label class="block space-y-1">
							<span class="font-medium text-[#1F2421]">Tanggal Beli</span>
							<input type="date" bind:value={acquisitionDate} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg" />
						</label>
						<label class="block space-y-1">
							<span class="font-medium text-[#1F2421]">Harga Perolehan (Rp)</span>
							<input type="number" min="1" bind:value={acquisitionCost} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg" />
						</label>
					</div>
				{/if}
				<div class="grid grid-cols-2 gap-2">
					<label class="block space-y-1">
						<span class="font-medium text-[#1F2421]">Umur Manfaat (Bulan)</span>
						<input type="number" min="1" bind:value={usefulLifeMonths} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg" />
					</label>
					<label class="block space-y-1">
						<span class="font-medium text-[#1F2421]">Nilai Residu (Rp)</span>
						<input type="number" min="0" bind:value={residualValue} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg" />
					</label>
				</div>
			</div>
			<div class="flex justify-end gap-2">
				<button type="button" onclick={() => (showAdd = false)} class="px-3.5 py-1.5 text-xs border border-[#D1D5DB] rounded-lg cursor-pointer">Batal</button>
				<button type="button" disabled={busy} onclick={handleSave} class="px-3.5 py-1.5 text-xs font-medium text-white bg-[#16A34A] rounded-lg cursor-pointer disabled:opacity-50">
					{busy ? 'Menyimpan...' : 'Simpan'}
				</button>
			</div>
		</div>
	</div>
{/if}
