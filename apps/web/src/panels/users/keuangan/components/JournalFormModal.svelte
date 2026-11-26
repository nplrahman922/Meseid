<script lang="ts">
	import { createJournal, updateJournal } from '../keuangan-api.service';
	import type { AccountOption, JournalRecord } from '../keuangan.types';

	interface Props {
		open: boolean;
		accounts: AccountOption[];
		editingJournal?: JournalRecord | null;
		onClose: () => void;
		onSaved: (msg: string) => Promise<void> | void;
	}

	let { open, accounts, editingJournal = null, onClose, onSaved }: Props = $props();

	let txDate = $state(new Date().toISOString().slice(0, 10));
	let description = $state('');
	let debitCode = $state('1101');
	let creditCode = $state('4101');
	let amount = $state(0);
	let partyName = $state('');
	let dueDate = $state('');
	let saving = $state(false);
	let errMsg = $state('');

	function isSubledgerAccountCode(code: string): boolean {
		const acc = accounts.find((a) => a.code === code);
		const nameLower = (acc?.name || '').toLowerCase();
		return (
			code.startsWith('1103') ||
			code.startsWith('2101') ||
			nameLower.includes('piutang') ||
			nameLower.includes('utang')
		);
	}

	let needsParty = $derived(isSubledgerAccountCode(debitCode) || isSubledgerAccountCode(creditCode));

	$effect(() => {
		if (open) {
			errMsg = '';
			if (editingJournal) {
				txDate = editingJournal.tx_date;
				description = editingJournal.description;
				const dLine = editingJournal.lines.find((l) => l.debit > 0);
				const cLine = editingJournal.lines.find((l) => l.credit > 0);
				debitCode = dLine?.account_code || accounts[0]?.code || '1101';
				creditCode = cLine?.account_code || accounts[1]?.code || '4101';
				amount = Number(editingJournal.total_amount || 0);
				partyName = '';
				dueDate = '';
			} else {
				txDate = new Date().toISOString().slice(0, 10);
				description = '';
				debitCode = accounts.find((a) => a.code === '1101' || a.is_cash)?.code || accounts[0]?.code || '1101';
				creditCode = accounts.find((a) => a.code === '4101' || a.type === 'revenue')?.code || accounts[1]?.code || '4101';
				amount = 0;
				partyName = '';
				dueDate = '';
			}
		}
	});

	async function handleSubmit() {
		errMsg = '';
		if (!description.trim()) {
			errMsg = 'Deskripsi transaksi wajib diisi.';
			return;
		}
		if (!debitCode || !creditCode || debitCode === creditCode) {
			errMsg = 'Akun Debit dan Akun Kredit harus dipilih dan berbeda.';
			return;
		}
		if (Number(amount) <= 0) {
			errMsg = 'Nominal harus lebih besar dari 0.';
			return;
		}

		const debitName = (accounts.find((a) => a.code === debitCode)?.name || '').toLowerCase();
		const creditName = (accounts.find((a) => a.code === creditCode)?.name || '').toLowerCase();
		const isPayable = debitCode.startsWith('2101') || creditCode.startsWith('2101') || debitName.includes('utang') || creditName.includes('utang');
		const pType = isPayable ? 'supplier' : 'customer';

		const debitIsSub = isSubledgerAccountCode(debitCode);
		const creditIsSub = isSubledgerAccountCode(creditCode);

		const lines = [
			{
				accountCode: debitCode,
				debit: Number(amount),
				credit: 0,
				...(debitIsSub && partyName.trim() ? { partyName: partyName.trim(), partyType: pType as any } : {}),
				...(debitIsSub && dueDate ? { dueDate } : {}),
			},
			{
				accountCode: creditCode,
				debit: 0,
				credit: Number(amount),
				...(creditIsSub && partyName.trim() ? { partyName: partyName.trim(), partyType: pType as any } : {}),
				...(creditIsSub && dueDate ? { dueDate } : {}),
			},
		];

		saving = true;
		try {
			if (editingJournal) {
				await updateJournal(editingJournal.id, {
					txDate,
					description: description.trim(),
					reason: 'Koreksi melalui Dashboard',
					lines,
				});
				await onSaved(`Transaksi ${editingJournal.journal_number} berhasil diperbarui.`);
			} else {
				await createJournal({
					txDate,
					description: description.trim(),
					lines,
				});
				await onSaved('Transaksi berhasil dicatat dan pembukuan diperbarui.');
			}
			onClose();
		} catch (e: any) {
			errMsg = e?.message || 'Gagal menyimpan transaksi.';
		} finally {
			saving = false;
		}
	}
</script>

{#if open}
	<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
		<div class="bg-white rounded-2xl border border-[#E5E7EB] w-full max-w-lg p-5 sm:p-6 space-y-4 shadow-xl">
			<div class="flex items-center justify-between">
				<h3 class="text-base font-semibold text-[#111111]">
					{editingJournal ? `Edit Transaksi (${editingJournal.journal_number})` : 'Catat Transaksi Jurnal Baru'}
				</h3>
				<button type="button" onclick={onClose} class="text-xs text-[#6B7280] hover:text-[#111111] cursor-pointer">Tutup ✕</button>
			</div>

			{#if errMsg}
				<div class="text-xs text-red-700 bg-red-50 border border-red-200 p-2.5 rounded-lg">{errMsg}</div>
			{/if}

			<div class="space-y-3 text-xs">
				<div class="grid grid-cols-2 gap-3">
					<label class="block space-y-1">
						<span class="font-medium text-[#111111]">Tanggal Transaksi</span>
						<input type="date" bind:value={txDate} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg" />
					</label>
					<label class="block space-y-1">
						<span class="font-medium text-[#111111]">Nominal (Rp)</span>
						<input type="number" min="1" bind:value={amount} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg" />
					</label>
				</div>

				<label class="block space-y-1">
					<span class="font-medium text-[#111111]">Keterangan / Deskripsi</span>
					<input bind:value={description} placeholder="Contoh: Penjualan katering harian" class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg" />
				</label>

				<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
					<label class="block space-y-1">
						<span class="font-medium text-[#111111]">Akun Debit (Bertambah/Masuk)</span>
						<select bind:value={debitCode} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg bg-white">
							{#each accounts as a (a.id)}
								<option value={a.code}>{a.code} — {a.name}</option>
							{/each}
						</select>
					</label>
					<label class="block space-y-1">
						<span class="font-medium text-[#111111]">Akun Kredit (Sumber/Keluar)</span>
						<select bind:value={creditCode} class="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg bg-white">
							{#each accounts as a (a.id)}
								<option value={a.code}>{a.code} — {a.name}</option>
							{/each}
						</select>
					</label>
				</div>

				{#if needsParty}
					<div class="grid grid-cols-2 gap-3 p-3 rounded-xl bg-gray-50 border border-gray-200">
						<label class="block space-y-1">
							<span class="font-medium text-[#111111]">Nama Supplier / Pelanggan</span>
							<input bind:value={partyName} placeholder="Contoh: Toko Jaya" class="w-full px-3 py-1.5 border border-[#D1D5DB] rounded-lg bg-white" />
						</label>
						<label class="block space-y-1">
							<span class="font-medium text-[#111111]">Jatuh Tempo (Opsional)</span>
							<input type="date" bind:value={dueDate} class="w-full px-3 py-1.5 border border-[#D1D5DB] rounded-lg bg-white" />
						</label>
					</div>
				{/if}
			</div>

			<div class="flex justify-end gap-2 pt-2">
				<button type="button" onclick={onClose} class="px-4 py-2 text-xs border border-[#D1D5DB] rounded-xl cursor-pointer">Batal</button>
				<button
					type="button"
					disabled={saving}
					onclick={handleSubmit}
					class="px-4 py-2 text-xs font-medium text-white bg-[#16A34A] hover:bg-[#15803D] rounded-xl cursor-pointer disabled:opacity-50"
				>
					{saving ? 'Menyimpan...' : editingJournal ? 'Simpan Revisi' : 'Catat Transaksi'}
				</button>
			</div>
		</div>
	</div>
{/if}
