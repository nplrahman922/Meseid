<script lang="ts">
	import { createTemplateDocument, getDocumentDownloadUrl } from '../dokumen-api.service';
	import type { GeneralDocTemplateKey } from '../dokumen.types';

	interface Props {
		isPro?: boolean;
		onCreated?: (msg: string) => Promise<void> | void;
	}

	let { isPro = true, onCreated }: Props = $props();

	let templateKey = $state<GeneralDocTemplateKey>('invoice');
	let outputFormat = $state<'pdf' | 'docx'>('pdf');
	let recipientName = $state('');
	let recipientPhone = $state('');
	let docNumber = $state('');
	let issueDate = $state(new Date().toISOString().slice(0, 10));
	let dueDate = $state('');
	let paymentStatus = $state<'unpaid' | 'partial' | 'paid'>('unpaid');
	let paymentMethod = $state('Transfer Bank');
	let discount = $state(0);
	let taxRatePercent = $state(0);
	let notes = $state('');
	let items = $state<Array<{ name: string; qty: number; unitPrice: number }>>([
		{ name: 'Paket Produk / Jasa', qty: 1, unitPrice: 100000 },
	]);
	let saving = $state(false);
	let errMsg = $state('');

	let subtotal = $derived(items.reduce((s, i) => s + Number(i.qty || 0) * Number(i.unitPrice || 0), 0));
	let netTotal = $derived(() => {
		const taxable = Math.max(0, subtotal - Math.max(0, Number(discount || 0)));
		const tax = Math.round((taxable * Math.max(0, Math.min(100, Number(taxRatePercent || 0)))) / 100);
		return taxable + tax;
	});

	function addItem() {
		items = [...items, { name: '', qty: 1, unitPrice: 0 }];
	}

	function removeItem(idx: number) {
		if (items.length <= 1) return;
		items = items.filter((_, i) => i !== idx);
	}

	async function handleCreate() {
		errMsg = '';
		if (!recipientName.trim()) {
			errMsg = 'Nama penerima / pelanggan wajib diisi.';
			return;
		}
		if (items.some((i) => !i.name.trim() || i.qty <= 0 || i.unitPrice < 0)) {
			errMsg = 'Pastikan semua baris item memiliki nama, qty > 0, dan harga valid.';
			return;
		}
		saving = true;
		try {
			const res = await createTemplateDocument({
				templateKey,
				outputFormat,
				fields: {
					docNumber: docNumber.trim() || undefined,
					issueDate,
					dueDate: dueDate || undefined,
					paymentStatus,
					paymentMethod: templateKey === 'receipt' || paymentStatus === 'paid' ? paymentMethod : undefined,
					discount: Math.max(0, Number(discount || 0)),
					taxRatePercent: Math.max(0, Math.min(100, Number(taxRatePercent || 0))),
					notes: notes.trim() || undefined,
					recipient: { name: recipientName.trim(), phone: recipientPhone.trim() || undefined },
					items,
				},
			});
			recipientName = '';
			docNumber = '';
			notes = '';
			await onCreated?.(`Dokumen ${res.fileName} (v1) berhasil dibuat.`);
			window.open(getDocumentDownloadUrl(res.documentId, res.versionNo), '_blank');
		} catch (e: any) {
			errMsg = e?.message || 'Gagal membuat dokumen template.';
		} finally {
			saving = false;
		}
	}
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-4">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<div>
			<h2 class="text-base sm:text-lg font-semibold text-[#1F2421]">
				Buat Dokumen Bisnis (Invoice / Penawaran / Kwitansi)
			</h2>
			<p class="text-xs text-[#6B726D]">Simpan dokumen terstruktur yang mudah diedit kapan saja dengan riwayat versi otomatis.</p>
		</div>
		<div class="flex gap-1.5 text-xs">
			{#each (['invoice', 'quotation', 'receipt'] as GeneralDocTemplateKey[]) as tpl}
				<button
					type="button"
					onclick={() => {
						templateKey = tpl;
						if (tpl === 'receipt') paymentStatus = 'paid';
					}}
					class="px-3 py-1 rounded-lg border cursor-pointer capitalize {templateKey === tpl ? 'bg-[#1D5E37] text-white border-[#1D5E37]' : 'bg-white text-[#4B5563] border-[#D1D5DB]'}"
				>
					{tpl}
				</button>
			{/each}
		</div>
	</div>

	{#if errMsg}
		<div class="text-xs text-red-700 bg-red-50 border border-red-200 p-2.5 rounded-lg">{errMsg}</div>
	{/if}

	<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
		<label class="block space-y-1">
			<span class="font-medium text-[#1F2421]">Kepada / Penerima *</span>
			<input bind:value={recipientName} placeholder="Nama pelanggan / perusahaan" class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg" />
		</label>
		<label class="block space-y-1">
			<span class="font-medium text-[#1F2421]">No. WhatsApp / Telp</span>
			<input bind:value={recipientPhone} placeholder="08..." class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg" />
		</label>
		<label class="block space-y-1">
			<span class="font-medium text-[#1F2421]">Tanggal Terbit</span>
			<input type="date" bind:value={issueDate} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg" />
		</label>
		<label class="block space-y-1">
			<span class="font-medium text-[#1F2421]">Format Output</span>
			<select bind:value={outputFormat} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg bg-white">
				<option value="pdf">PDF Resmi (.pdf)</option>
				<option value="docx">Word (.docx)</option>
			</select>
		</label>
	</div>

	<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
		<label class="block space-y-1">
			<span class="font-medium text-[#1F2421]">Status Pembayaran</span>
			<select bind:value={paymentStatus} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg bg-white">
				<option value="unpaid">Belum Lunas</option>
				<option value="partial">Dibayar Sebagian</option>
				<option value="paid">Lunas</option>
			</select>
		</label>
		<label class="block space-y-1">
			<span class="font-medium text-[#1F2421]">Metode Pembayaran</span>
			<select bind:value={paymentMethod} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg bg-white">
				<option value="Transfer Bank">Transfer Bank</option>
				<option value="Tunai">Tunai</option>
				<option value="QRIS / E-Wallet">QRIS / E-Wallet</option>
			</select>
		</label>
		<label class="block space-y-1">
			<span class="font-medium text-[#1F2421]">Diskon (Rp)</span>
			<input type="number" min="0" bind:value={discount} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg text-right" />
		</label>
		<label class="block space-y-1">
			<span class="font-medium text-[#1F2421]">Pajak / PPN (%)</span>
			<input type="number" min="0" max="100" bind:value={taxRatePercent} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg text-right" />
		</label>
	</div>

	<label class="block space-y-1 text-xs">
		<span class="font-medium text-[#1F2421]">Catatan / Keterangan Pembayaran</span>
		<input bind:value={notes} placeholder="Mis. Pembayaran termin 1 kontrak jasa servis / No. rek tujuan" class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg" />
	</label>

	<div class="space-y-2">
		<div class="flex items-center justify-between text-xs">
			<span class="font-medium text-[#1F2421]">Item Baris</span>
			<button type="button" onclick={addItem} class="text-[#16A34A] hover:underline font-medium cursor-pointer">+ Tambah Item</button>
		</div>
		{#each items as item, idx}
			<div class="grid grid-cols-12 gap-2 text-xs items-center">
				<input bind:value={item.name} placeholder="Nama barang / jasa" class="col-span-6 px-3 py-1.5 border border-[#D1D5DB] rounded-lg" />
				<input type="number" min="1" bind:value={item.qty} placeholder="Qty" class="col-span-2 px-2 py-1.5 border border-[#D1D5DB] rounded-lg text-right" />
				<input type="number" min="0" bind:value={item.unitPrice} placeholder="Harga" class="col-span-3 px-2 py-1.5 border border-[#D1D5DB] rounded-lg text-right" />
				<button type="button" onclick={() => removeItem(idx)} class="col-span-1 text-red-500 hover:text-red-700 cursor-pointer" title="Hapus baris">✕</button>
			</div>
		{/each}
	</div>

	<div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#F3F3EE] text-xs">
		<div class="text-[#1F2421]">
			Estimasi Total: <strong class="text-sm">Rp {netTotal().toLocaleString('id-ID')}</strong>
		</div>
		<button
			type="button"
			disabled={saving || !isPro}
			onclick={handleCreate}
			class="px-5 py-2 font-medium text-white bg-[#16A34A] hover:bg-[#1D5E37] rounded-lg cursor-pointer disabled:opacity-50"
		>
			{!isPro ? 'Khusus Paket Pro' : saving ? 'Menyimpan...' : `Buat ${templateKey.toUpperCase()} (${outputFormat.toUpperCase()})`}
		</button>
	</div>
</div>
