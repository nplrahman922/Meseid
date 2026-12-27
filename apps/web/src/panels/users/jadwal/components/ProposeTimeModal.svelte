<script lang="ts">
	import type { OrderInquiry } from '../jadwal.types';
	import {
		formatIsoToZonedParts,
		getTzShortLabel,
		zonedInputToIso,
	} from '../jadwal-api.service';

	interface Props {
		isOpen: boolean;
		inquiry: OrderInquiry | null;
		ownerTimezone?: string;
		onClose: () => void;
		onSubmit: (bookingId: string, payload: { proposedStartAt: string; proposedEndAt: string; note?: string }) => Promise<void>;
	}

	let { isOpen, inquiry, ownerTimezone = 'Asia/Jakarta', onClose, onSubmit }: Props = $props();

	let dateStr = $state(new Date(Date.now() + 86400000).toISOString().split('T')[0]);
	let startTime = $state('10:00');
	let endTime = $state('11:00');
	let note = $state('');
	let errorMessage = $state('');
	let isSubmitting = $state(false);
	let tzLabel = $derived(getTzShortLabel(ownerTimezone));

	$effect(() => {
		if (isOpen && inquiry?.requestedStartAt) {
			const startParts = formatIsoToZonedParts(inquiry.requestedStartAt, ownerTimezone);
			const endFallback = new Date(
				new Date(inquiry.requestedStartAt).getTime() + 3600000
			).toISOString();
			const endParts = formatIsoToZonedParts(
				inquiry.requestedEndAt || endFallback,
				ownerTimezone
			);
			if (startParts) {
				dateStr = startParts.dateStr;
				startTime = startParts.timeStr;
			}
			if (endParts) {
				endTime = endParts.timeStr;
			}
			errorMessage = '';
			note = '';
		}
	});

	async function handleSubmit(e: Event) {
		e.preventDefault();
		if (!inquiry) return;
		errorMessage = '';

		const startIso = zonedInputToIso(dateStr, startTime, ownerTimezone);
		const endIso = zonedInputToIso(dateStr, endTime, ownerTimezone);
		if (new Date(endIso) <= new Date(startIso)) {
			errorMessage = 'Waktu selesai harus lebih lambat dari waktu mulai.';
			return;
		}

		try {
			isSubmitting = true;
			await onSubmit(inquiry.id, {
				proposedStartAt: startIso,
				proposedEndAt: endIso,
				note: note.trim() || undefined,
			});
			onClose();
		} catch (err: any) {
			errorMessage = err.message || 'Gagal mengirim usulan waktu baru.';
		} finally {
			isSubmitting = false;
		}
	}
</script>

{#if isOpen && inquiry}
	<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
		<div class="bg-white rounded-2xl border border-[#E5E5DF] w-full max-w-md p-6 shadow-xl space-y-5">
			<div class="flex items-center justify-between border-b border-[#F3F3EE] pb-3">
				<div>
					<h3 class="text-base font-semibold text-[#1F2421]">Usulkan Waktu Alternatif</h3>
					<p class="text-xs text-[#6B726D] mt-0.5">
						Kirim tawaran waktu baru ke <strong>{inquiry.customerName}</strong> ({inquiry.orderSummary})
					</p>
				</div>
				<button
					type="button"
					aria-label="Tutup modal"
					onclick={onClose}
					class="text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
				>
					✕
				</button>
			</div>

			{#if errorMessage}
				<div class="bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl px-3.5 py-2.5">
					{errorMessage}
				</div>
			{/if}

			<form onsubmit={handleSubmit} class="space-y-4">
				<div class="space-y-1.5">
					<label for="prop-date" class="block text-xs font-medium text-[#374151]">Tanggal Alternatif</label>
					<input
						id="prop-date"
						type="date"
						bind:value={dateStr}
						required
						class="w-full rounded-xl border border-[#D1D5DB] px-3.5 py-2 text-xs text-[#1F2421] focus:border-[#16A34A] focus:outline-none"
					/>
				</div>

				<div class="grid grid-cols-2 gap-3">
					<div class="space-y-1.5">
						<label for="prop-start" class="block text-xs font-medium text-[#374151]">Jam Mulai ({tzLabel})</label>
						<input
							id="prop-start"
							type="time"
							bind:value={startTime}
							required
							class="w-full rounded-xl border border-[#D1D5DB] px-3.5 py-2 text-xs text-[#1F2421] focus:border-[#16A34A] focus:outline-none"
						/>
					</div>
					<div class="space-y-1.5">
						<label for="prop-end" class="block text-xs font-medium text-[#374151]">Jam Selesai ({tzLabel})</label>
						<input
							id="prop-end"
							type="time"
							bind:value={endTime}
							required
							class="w-full rounded-xl border border-[#D1D5DB] px-3.5 py-2 text-xs text-[#1F2421] focus:border-[#16A34A] focus:outline-none"
						/>
					</div>
				</div>

				<div class="space-y-1.5">
					<label for="prop-note" class="block text-xs font-medium text-[#374151]">Catatan untuk Pembeli (Opsional)</label>
					<textarea
						id="prop-note"
						bind:value={note}
						rows="2"
						placeholder="Contoh: Slot awal sudah penuh, jam ini tersedia."
						class="w-full rounded-xl border border-[#D1D5DB] px-3.5 py-2 text-xs text-[#1F2421] focus:border-[#16A34A] focus:outline-none"
					></textarea>
				</div>

				<div class="flex items-center justify-end gap-2 pt-2 border-t border-[#F3F3EE]">
					<button
						type="button"
						onclick={onClose}
						class="px-4 py-2 text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors cursor-pointer"
					>
						Batal
					</button>
					<button
						type="submit"
						disabled={isSubmitting}
						class="px-4 py-2 text-xs font-medium text-white bg-[#16A34A] hover:bg-[#1D5E37] rounded-xl transition-colors cursor-pointer disabled:opacity-60"
					>
						{isSubmitting ? 'Mengirim...' : 'Kirim Usulan via Chat'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
