<script lang="ts">
	import { getTzShortLabel, toLocalDateKey, zonedInputToIso } from '../jadwal-api.service';

	interface Props {
		isOpen: boolean;
		ownerTimezone?: string;
		initialDateStr?: string | null;
		defaultLeadMinutes?: number[];
		onClose: () => void;
		onSubmit: (data: {
			title: string;
			start_at: string;
			end_at: string;
			description?: string;
			reminder_minutes_override?: number[] | null;
			notify_on_start_override?: boolean | null;
		}) => Promise<void>;
	}

	let {
		isOpen,
		ownerTimezone = 'Asia/Jakarta',
		initialDateStr = null,
		defaultLeadMinutes = [10],
		onClose,
		onSubmit
	}: Props = $props();

	let title = $state('');
	let dateStr = $state(toLocalDateKey(new Date().toISOString(), 'Asia/Jakarta'));
	let startTime = $state('10:00');
	let endTime = $state('11:00');
	let description = $state('');
	let reminderMode = $state<'default' | 'custom' | 'none'>('default');
	let customReminderMin = $state(20);
	let errorMessage = $state('');
	let isSubmitting = $state(false);
	let tzLabel = $derived(getTzShortLabel(ownerTimezone));
	let defaultLabel = $derived(
		defaultLeadMinutes.length > 0 ? `${defaultLeadMinutes.join(', ')} menit` : 'Tanpa pra-acara'
	);

	$effect(() => {
		if (isOpen) {
			dateStr =
				initialDateStr ||
				toLocalDateKey(new Date().toISOString(), ownerTimezone) ||
				new Date().toISOString().slice(0, 10);
		}
	});

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		errorMessage = '';

		if (!title.trim()) {
			errorMessage = 'Judul agenda tidak boleh kosong.';
			return;
		}

		const startAtIso = zonedInputToIso(dateStr, startTime, ownerTimezone);
		const endAtIso = zonedInputToIso(dateStr, endTime, ownerTimezone);

		if (new Date(endAtIso) <= new Date(startAtIso)) {
			errorMessage = 'Jam selesai harus lebih lambat dari jam mulai.';
			return;
		}

		try {
			isSubmitting = true;
			const reminderOverride =
				reminderMode === 'default'
					? null
					: reminderMode === 'none'
						? []
						: [Math.max(1, Math.min(10080, Math.round(Number(customReminderMin) || 10)))];

			await onSubmit({
				title: title.trim(),
				start_at: startAtIso,
				end_at: endAtIso,
				description: description.trim() || undefined,
				reminder_minutes_override: reminderOverride,
				notify_on_start_override: null,
			});
			// Reset
			title = '';
			description = '';
			reminderMode = 'default';
			onClose();
		} catch (err: any) {
			errorMessage = err.message || 'Gagal menyimpan agenda.';
		} finally {
			isSubmitting = false;
		}
	}
</script>

{#if isOpen}
	<div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-fade-in">
		<div class="bg-white rounded-2xl border border-[#E5E5DF] shadow-xl w-full max-w-md p-6 space-y-5">
			<!-- Header -->
			<div class="flex items-center justify-between pb-3 border-b border-[#F3F3EE]">
				<h3 class="text-base font-semibold text-[#1F2421]">
					Tambah Jadwal Baru
				</h3>
				<button
					type="button"
					onclick={onClose}
					class="text-[#8A918C] hover:text-[#1F2421] transition-colors p-1"
				>
					✕
				</button>
			</div>

			<!-- Error Alert -->
			{#if errorMessage}
				<div class="p-3 text-xs bg-red-50 text-red-700 border border-red-200 rounded-xl">
					{errorMessage}
				</div>
			{/if}

			<!-- Form -->
			<form onsubmit={handleSubmit} class="space-y-4">
				<div class="space-y-1.5">
					<label for="sched-title" class="block text-xs font-medium text-[#374151]">
						Nama Agenda / Acara
					</label>
					<input
						id="sched-title"
						type="text"
						bind:value={title}
						placeholder="Contoh: Rapat Koordinasi Suplier"
						required
						class="w-full px-3.5 py-2 text-xs rounded-xl border border-[#D1D5DB] focus:outline-hidden focus:border-[#16A34A] focus:ring-1 focus:ring-[#16A34A]"
					/>
				</div>

				<div class="space-y-1.5">
					<label for="sched-date" class="block text-xs font-medium text-[#374151]">
						Tanggal
					</label>
					<input
						id="sched-date"
						type="date"
						bind:value={dateStr}
						required
						class="w-full px-3.5 py-2 text-xs rounded-xl border border-[#D1D5DB] focus:outline-hidden focus:border-[#16A34A] focus:ring-1 focus:ring-[#16A34A]"
					/>
				</div>

				<div class="grid grid-cols-2 gap-3">
					<div class="space-y-1.5">
						<label for="sched-start" class="block text-xs font-medium text-[#374151]">
							Jam Mulai ({tzLabel})
						</label>
						<input
							id="sched-start"
							type="time"
							bind:value={startTime}
							required
							class="w-full px-3.5 py-2 text-xs rounded-xl border border-[#D1D5DB] focus:outline-hidden focus:border-[#16A34A] focus:ring-1 focus:ring-[#16A34A]"
						/>
					</div>

					<div class="space-y-1.5">
						<label for="sched-end" class="block text-xs font-medium text-[#374151]">
							Jam Selesai ({tzLabel})
						</label>
						<input
							id="sched-end"
							type="time"
							bind:value={endTime}
							required
							class="w-full px-3.5 py-2 text-xs rounded-xl border border-[#D1D5DB] focus:outline-hidden focus:border-[#16A34A] focus:ring-1 focus:ring-[#16A34A]"
						/>
					</div>
				</div>

				<div class="space-y-1.5">
					<label for="sched-reminder-mode" class="block text-xs font-medium text-[#374151]">
						Pengingat WhatsApp / Telegram
					</label>
					<select
						id="sched-reminder-mode"
						bind:value={reminderMode}
						class="w-full px-3.5 py-2 text-xs rounded-xl border border-[#D1D5DB] bg-white focus:outline-hidden focus:border-[#16A34A] focus:ring-1 focus:ring-[#16A34A]"
					>
						<option value="default">Ikuti Default Global ({defaultLabel} + jam mulai)</option>
						<option value="custom">Custom menit khusus meet ini</option>
						<option value="none">Tanpa pra-acara (hanya notif jam mulai)</option>
					</select>
					{#if reminderMode === 'custom'}
						<div class="flex items-center gap-2 pt-1">
							<input
								type="number"
								min="1"
								max="10080"
								bind:value={customReminderMin}
								class="w-28 px-3 py-1.5 text-xs rounded-lg border border-[#D1D5DB] focus:outline-hidden focus:border-[#16A34A]"
							/>
							<span class="text-xs text-[#6B726D]">menit sebelum acara (+ notif jam mulai)</span>
						</div>
					{/if}
				</div>

				<div class="space-y-1.5">
					<label for="sched-desc" class="block text-xs font-medium text-[#374151]">
						Catatan (Opsional)
					</label>
					<textarea
						id="sched-desc"
						bind:value={description}
						rows={2}
						placeholder="Catatan tambahan agenda..."
						class="w-full px-3.5 py-2 text-xs rounded-xl border border-[#D1D5DB] focus:outline-hidden focus:border-[#16A34A] focus:ring-1 focus:ring-[#16A34A]"
					></textarea>
				</div>

				<!-- Actions -->
				<div class="pt-3 flex items-center justify-end gap-2 border-t border-[#F3F3EE]">
					<button
						type="button"
						onclick={onClose}
						disabled={isSubmitting}
						class="px-4 py-2 text-xs font-medium text-[#374151] hover:bg-gray-100 rounded-xl transition-colors"
					>
						Batal
					</button>
					<button
						type="submit"
						disabled={isSubmitting}
						class="px-4 py-2 text-xs font-medium text-white bg-[#16A34A] hover:bg-[#1D5E37] rounded-xl transition-colors disabled:opacity-60"
					>
						{isSubmitting ? 'Menyimpan...' : 'Simpan ke Jadwal'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
