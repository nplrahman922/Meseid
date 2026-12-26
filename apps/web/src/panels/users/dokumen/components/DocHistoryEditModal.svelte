<script lang="ts">
	import {
		getDocumentDownloadUrl,
		patchDocumentFields,
		revertDocumentVersion,
	} from '../dokumen-api.service';
	import type { BackendDocumentRecord } from '../dokumen.types';

	interface Props {
		isPro?: boolean;
		doc: BackendDocumentRecord | null;
		mode: 'history' | 'edit' | null;
		onClose: () => void;
		onMutated: (msg: string) => Promise<void> | void;
	}

	let { isPro = true, doc, mode, onClose, onMutated }: Props = $props();

	let busy = $state(false);
	let errMsg = $state('');
	let recipientName = $state('');
	let paymentStatus = $state<'unpaid' | 'partial' | 'paid'>('unpaid');
	let notes = $state('');
	let itemName = $state('');
	let itemQty = $state(1);
	let itemPrice = $state(0);

	$effect(() => {
		if (doc && mode === 'edit' && doc.snapshot_json) {
			recipientName = doc.snapshot_json.recipient?.name || '';
			paymentStatus = doc.snapshot_json.paymentStatus || 'unpaid';
			notes = doc.snapshot_json.notes || '';
			const first = doc.snapshot_json.items?.[0];
			itemName = first?.name || '';
			itemQty = first?.qty || 1;
			itemPrice = first?.unitPrice || 0;
			errMsg = '';
		}
	});

	async function handleRevert(versionNo: number) {
		if (!doc) return;
		busy = true;
		errMsg = '';
		try {
			const res = await revertDocumentVersion(doc.id, { targetVersionNo: versionNo });
			await onMutated(`Dokumen dikembalikan ke isi versi v${res.revertedFromVersion} dan disimpan sebagai v${res.versionNo}.`);
			onClose();
		} catch (e: any) {
			errMsg = e?.message || 'Gagal mengembalikan versi dokumen.';
		} finally {
			busy = false;
		}
	}

	async function handleSavePatch() {
		if (!doc || !doc.snapshot_json) return;
		busy = true;
		errMsg = '';
		try {
			const nextItems = [...(doc.snapshot_json.items || [])];
			if (nextItems[0]) {
				nextItems[0] = {
					...nextItems[0],
					name: itemName.trim() || nextItems[0].name,
					qty: Number(itemQty),
					unitPrice: Number(itemPrice),
				};
			}
			const res = await patchDocumentFields(doc.id, {
				fields: {
					recipient: { name: recipientName.trim() },
					paymentStatus,
					notes,
					items: nextItems,
				},
			});
			await onMutated(`Dokumen diperbarui menjadi versi v${res.versionNo}.`);
			onClose();
		} catch (e: any) {
			errMsg = e?.message || 'Gagal memperbarui dokumen.';
		} finally {
			busy = false;
		}
	}
</script>

{#if doc && mode}
	<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
		<div class="bg-white rounded-2xl border border-[#E5E7EB] w-full max-w-xl p-5 sm:p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
			<div class="flex items-center justify-between gap-2">
				<h3 class="text-base font-semibold text-[#111111]">
					{mode === 'history' ? `Riwayat Versi — ${doc.title}` : `Ubah Isi — ${doc.title}`}
				</h3>
				<button type="button" onclick={onClose} class="inline-flex items-center gap-1 text-xs text-[#6B7280] hover:text-[#111111] cursor-pointer">
					<span>Tutup</span>
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<line x1="18" y1="6" x2="6" y2="18" />
						<line x1="6" y1="6" x2="18" y2="18" />
					</svg>
				</button>
			</div>

			{#if errMsg}
				<div class="text-xs text-red-700 bg-red-50 border border-red-200 p-2.5 rounded-lg">{errMsg}</div>
			{/if}

			{#if mode === 'history'}
				<div class="divide-y divide-[#F3F4F6] text-xs">
					{#each doc.versions as v (v.id)}
						<div class="py-3 flex flex-wrap items-center justify-between gap-2">
							<div class="space-y-0.5">
								<div class="font-semibold text-[#111111]">
									v{v.version_no} · {v.file_name || doc.title}
								</div>
								{#if v.change_note}
									<div class="text-[#4B5563]">{v.change_note}</div>
								{/if}
								{#if v.diff_summary && v.diff_summary.length > 0}
									<div class="text-[11px] font-mono text-[#6B7280]">
										Diubah: {v.diff_summary.map((d) => d.path).join(', ')}
									</div>
								{/if}
							</div>
							<div class="flex items-center gap-2">
								<a
									href={getDocumentDownloadUrl(doc.id, v.version_no)}
									target="_blank"
									class="px-2.5 py-1 border border-[#D1D5DB] rounded-lg hover:bg-gray-50 text-[#111111]"
								>
									Unduh v{v.version_no}
								</a>
								{#if isPro && v.snapshot_json && v.version_no !== doc.latest_version_no}
									<button
										type="button"
										disabled={busy}
										onclick={() => handleRevert(v.version_no)}
										class="px-2.5 py-1 rounded-lg bg-[#E8F9E6] text-[#0E6B2B] border border-[#C6F0C2] font-medium cursor-pointer disabled:opacity-50"
									>
										Kembalikan ke v{v.version_no}
									</button>
								{/if}
							</div>
						</div>
					{/each}
				</div>
			{:else if mode === 'edit' && doc.snapshot_json}
				<div class="space-y-3 text-xs">
					<label class="block space-y-1">
						<span class="font-medium text-[#111111]">Nama Penerima</span>
						<input bind:value={recipientName} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg" />
					</label>
					<div class="grid grid-cols-3 gap-2">
						<label class="col-span-3 sm:col-span-1 block space-y-1">
							<span class="font-medium text-[#111111]">Item #1</span>
							<input bind:value={itemName} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg" />
						</label>
						<label class="block space-y-1">
							<span class="font-medium text-[#111111]">Qty</span>
							<input type="number" min="1" bind:value={itemQty} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg" />
						</label>
						<label class="block space-y-1">
							<span class="font-medium text-[#111111]">Harga Satuan</span>
							<input type="number" min="0" bind:value={itemPrice} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg" />
						</label>
					</div>
					<label class="block space-y-1">
						<span class="font-medium text-[#111111]">Status Pembayaran</span>
						<select bind:value={paymentStatus} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg bg-white">
							<option value="unpaid">Belum Lunas</option>
							<option value="partial">Bayar Sebagian</option>
							<option value="paid">Lunas</option>
						</select>
					</label>
					<label class="block space-y-1">
						<span class="font-medium text-[#111111]">Catatan</span>
						<textarea rows="2" bind:value={notes} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg"></textarea>
					</label>
				</div>
				<div class="flex justify-end gap-2 pt-2">
					<button type="button" onclick={onClose} class="px-4 py-2 text-xs border border-[#D1D5DB] rounded-lg cursor-pointer">Batal</button>
					<button
						type="button"
						disabled={busy}
						onclick={handleSavePatch}
						class="px-4 py-2 text-xs font-medium text-white bg-[#16A34A] hover:bg-[#15803D] rounded-lg cursor-pointer disabled:opacity-50"
					>
						{busy ? 'Menyimpan Versi Baru...' : 'Simpan sebagai Versi Baru'}
					</button>
				</div>
			{/if}
		</div>
	</div>
{/if}
