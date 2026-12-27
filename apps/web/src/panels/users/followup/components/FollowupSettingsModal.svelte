<script lang="ts">
	import type { FollowupNotifyChannel, ProactiveFollowupConfig } from '../followup.types';

	interface Props {
		open: boolean;
		config: ProactiveFollowupConfig;
		saving: boolean;
		onClose: () => void;
		onSave: (patch: Partial<ProactiveFollowupConfig>) => void;
	}

	let { open, config, saving, onClose, onSave }: Props = $props();

	let inactivityHours = $state(6);
	let minPotentialScore = $state(65);
	let dailySendLimit = $state(15);
	let notifyChannel = $state<FollowupNotifyChannel>('auto');
	let customRecipient = $state('');
	let respectOperatingHours = $state(true);
	let useKbContext = $state(true);
	let customLeadCriteria = $state('');

	$effect(() => {
		if (open) {
			inactivityHours = config.inactivity_hours;
			minPotentialScore = config.min_potential_score;
			dailySendLimit = config.daily_send_limit;
			notifyChannel = config.notify_channel;
			customRecipient = config.custom_notify_recipient || '';
			respectOperatingHours = config.respect_operating_hours;
			useKbContext = config.use_kb_context ?? true;
			customLeadCriteria = config.custom_lead_criteria || '';
		}
	});

	function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		onSave({
			inactivity_hours: Number(inactivityHours),
			min_potential_score: Number(minPotentialScore),
			daily_send_limit: Number(dailySendLimit),
			notify_channel: notifyChannel,
			custom_notify_recipient: customRecipient.trim() ? customRecipient.trim() : null,
			respect_operating_hours: respectOperatingHours,
			use_kb_context: useKbContext,
			custom_lead_criteria: customLeadCriteria.trim() ? customLeadCriteria.trim().slice(0, 600) : null
		});
	}
</script>

{#if open}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1F2421]/40 backdrop-blur-[2px]"
		role="dialog"
		aria-modal="true"
		aria-labelledby="followup-settings-title"
	>
		<div class="w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl bg-white border border-[#E5E5DF] shadow-xl overflow-hidden">
			<div class="px-5 py-4 border-b border-[#EFEFE9] bg-[#FAF9F6] flex items-center justify-between gap-2 shrink-0">
				<div class="inline-flex items-center gap-2">
					<svg class="w-4 h-4 text-[#1D5E37]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
					</svg>
					<h3 id="followup-settings-title" class="text-sm font-inter font-semibold text-[#1F2421]">
						Pengaturan Anti-Spam &amp; Notifikasi Owner
					</h3>
				</div>
				<button
					type="button"
					onclick={onClose}
					aria-label="Tutup pengaturan"
					class="p-1 rounded-lg text-[#6B726D] hover:bg-[#EFEFE9] cursor-pointer"
				>
					<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<line x1="18" y1="6" x2="6" y2="18" />
						<line x1="6" y1="6" x2="18" y2="18" />
					</svg>
				</button>
			</div>

			<form onsubmit={handleSubmit} class="p-5 space-y-4 overflow-y-auto">
				<div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
					<div class="space-y-1">
						<label for="fu-hours" class="block text-xs font-inter font-medium text-[#3D4440]">
							Jeda Diam (Jam)
						</label>
						<input
							id="fu-hours"
							type="number"
							min="2"
							max="72"
							bind:value={inactivityHours}
							class="w-full px-3 py-2 rounded-xl border border-[#DCDCD5] text-sm font-inter text-[#1F2421]"
						/>
					</div>

					<div class="space-y-1">
						<label for="fu-score" class="block text-xs font-inter font-medium text-[#3D4440]">
							Skor Min (%)
						</label>
						<input
							id="fu-score"
							type="number"
							min="40"
							max="95"
							bind:value={minPotentialScore}
							class="w-full px-3 py-2 rounded-xl border border-[#DCDCD5] text-sm font-inter text-[#1F2421]"
						/>
					</div>

					<div class="space-y-1">
						<label for="fu-daily" class="block text-xs font-inter font-medium text-[#3D4440]">
							Batas / Hari (Maks 30)
						</label>
						<input
							id="fu-daily"
							type="number"
							min="1"
							max="30"
							bind:value={dailySendLimit}
							class="w-full px-3 py-2 rounded-xl border border-[#DCDCD5] text-sm font-inter text-[#1F2421]"
						/>
					</div>
				</div>

				<div class="space-y-1.5">
					<label for="fu-channel" class="block text-xs font-inter font-medium text-[#3D4440]">
						Kanal Notifikasi Izin Owner
					</label>
					<select
						id="fu-channel"
						bind:value={notifyChannel}
						class="w-full px-3 py-2 rounded-xl border border-[#DCDCD5] bg-white text-xs font-inter text-[#1F2421]"
					>
						<option value="auto">Otomatis (WhatsApp jika terhubung, lalu Telegram)</option>
						<option value="whatsapp">WhatsApp Owner</option>
						<option value="telegram">Telegram Owner (dengan tombol cepat)</option>
						<option value="dashboard_only">Hanya di Dashboard (tanpa notifikasi chat)</option>
					</select>
				</div>

				<div class="space-y-1.5">
					<label for="fu-recipient" class="block text-xs font-inter font-medium text-[#3D4440]">
						Nomor WA / Chat ID Tujuan Notifikasi (Opsional)
					</label>
					<input
						id="fu-recipient"
						type="text"
						bind:value={customRecipient}
						placeholder="Kosongkan untuk pakai nomor Owner utama"
						class="w-full px-3 py-2 rounded-xl border border-[#DCDCD5] text-xs font-inter text-[#1F2421]"
					/>
				</div>

				<div class="space-y-1.5">
					<label for="fu-criteria" class="block text-xs font-inter font-medium text-[#3D4440]">
						Kriteria Prospek Khusus Bisnis Anda (Opsional)
					</label>
					<textarea
						id="fu-criteria"
						rows="3"
						maxlength="600"
						bind:value={customLeadCriteria}
						placeholder="Contoh: Hanya anggap potensial jika menanyakan catering/nasi kotak, biaya kursus, atau booking servis; abaikan pertanyaan ringan."
						class="w-full px-3 py-2 rounded-xl border border-[#DCDCD5] text-xs font-inter text-[#1F2421] leading-relaxed resize-y"
					></textarea>
					<div class="text-[11px] font-inter text-[#78807A]">
						Aturan ini menjadi prioritas utama AI saat memilah pelanggan yang layak di-follow-up.
					</div>
				</div>

				<label class="flex items-start gap-2.5 p-3 rounded-xl bg-[#FAF9F6] border border-[#E5E5DF] cursor-pointer">
					<input
						type="checkbox"
						bind:checked={useKbContext}
						class="mt-0.5 accent-[#1D5E37] rounded cursor-pointer"
					/>
					<span class="text-xs font-inter text-[#3D4440] leading-relaxed">
						<strong class="font-semibold text-[#1F2421]">Gunakan Knowledge Base publik untuk menilai prospek</strong>
						<span class="block text-[11px] text-[#6B726D]">
							AI mencocokkan topik obrolan pelanggan dengan daftar produk/menu/layanan di Knowledge Base publik Anda (catatan internal tidak pernah dibagikan).
						</span>
					</span>
				</label>

				<label class="flex items-start gap-2.5 p-3 rounded-xl bg-[#FAF9F6] border border-[#E5E5DF] cursor-pointer">
					<input
						type="checkbox"
						bind:checked={respectOperatingHours}
						class="mt-0.5 accent-[#1D5E37] rounded cursor-pointer"
					/>
					<span class="text-xs font-inter text-[#3D4440] leading-relaxed">
						<strong class="font-semibold text-[#1F2421]">Wajib patuhi Jam Operasional</strong>
						<span class="block text-[11px] text-[#6B726D]">
							Jika jadwal jatuh di malam hari atau tanggal libur, pengiriman otomatis digeser ke jam buka berikutnya.
						</span>
					</span>
				</label>

				<div class="pt-2 flex items-center justify-end gap-2">
					<button
						type="button"
						onclick={onClose}
						disabled={saving}
						class="px-3.5 py-2 rounded-xl border border-[#DCDCD5] bg-white hover:bg-[#F3F3EE] text-xs font-inter font-medium text-[#3D4440] cursor-pointer"
					>
						Batal
					</button>
					<button
						type="submit"
						disabled={saving}
						class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D5E37] hover:bg-[#164A2B] disabled:opacity-50 text-white text-xs font-inter font-medium cursor-pointer"
					>
						<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<polyline points="20 6 9 17 4 12" />
						</svg>
						<span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
