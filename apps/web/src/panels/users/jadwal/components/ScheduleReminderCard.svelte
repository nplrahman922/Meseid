<script lang="ts">
	import type { ReminderPreferredChannel, ReminderSettingsState } from '../jadwal.types';

	interface Props {
		settings: ReminderSettingsState;
		onSave: (next: Partial<ReminderSettingsState>) => Promise<void>;
	}

	let { settings, onSave }: Props = $props();

	let enabled = $state(true);
	let leadMinutes = $state<number[]>([10]);
	let notifyOnStart = $state(true);
	let preferredChannel = $state<ReminderPreferredChannel>('auto');
	let customMinutesInput = $state('');
	let isSaving = $state(false);

	const presets = [5, 10, 15, 30, 60];

	$effect(() => {
		enabled = settings.enabled;
		leadMinutes = [...(settings.lead_minutes ?? [10])];
		notifyOnStart = settings.notify_on_start;
		preferredChannel = settings.preferred_channel;
	});

	function togglePreset(min: number) {
		if (leadMinutes.includes(min)) {
			leadMinutes = leadMinutes.filter((m) => m !== min);
		} else {
			leadMinutes = [...leadMinutes, min].sort((a, b) => b - a);
		}
	}

	function addCustomMinute() {
		const val = Math.round(Number(customMinutesInput));
		if (!Number.isFinite(val) || val < 1 || val > 10080) return;
		if (!leadMinutes.includes(val)) {
			leadMinutes = [...leadMinutes, val].sort((a, b) => b - a);
		}
		customMinutesInput = '';
	}

	async function handleSave() {
		try {
			isSaving = true;
			await onSave({
				enabled,
				lead_minutes: leadMinutes,
				notify_on_start: notifyOnStart,
				preferred_channel: preferredChannel,
			});
		} finally {
			isSaving = false;
		}
	}
</script>

<div class="bg-white rounded-2xl border border-[#E5E7EB] p-5 sm:p-6 space-y-4">
	<div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
		<div>
			<h2 class="text-sm sm:text-base font-semibold text-[#111111]">
				Pengingat Jadwal Otomatis (Default Global)
			</h2>
			<p class="text-xs text-[#6B7280] mt-0.5">
				Berlaku sama untuk WhatsApp & Telegram pada semua agenda yang tidak dikustomisasi per-meet.
			</p>
		</div>

		<label class="inline-flex items-center gap-2 cursor-pointer select-none">
			<input type="checkbox" bind:checked={enabled} class="w-4 h-4 accent-[#16A34A] rounded" />
			<span class="text-xs font-medium text-[#111111]">{enabled ? 'Aktif' : 'Nonaktif'}</span>
		</label>
	</div>

	{#if enabled}
		<div class="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
			<!-- Pilihan Menit Default -->
			<div class="space-y-2.5 bg-[#F9FAFB] rounded-xl p-4 border border-gray-100">
				<div class="text-xs font-medium text-[#374151]">
					Ingatkan sebelum acara (menit):
				</div>
				<div class="flex flex-wrap gap-1.5">
					{#each presets as p}
						<button
							type="button"
							onclick={() => togglePreset(p)}
							class={`px-2.5 py-1 text-xs rounded-lg border transition-colors cursor-pointer ${
								leadMinutes.includes(p)
									? 'bg-[#16A34A] text-white border-[#16A34A] font-medium'
									: 'bg-white text-[#374151] border-[#D1D5DB] hover:bg-gray-50'
							}`}
						>
							{p} mnt
						</button>
					{/each}
					{#each leadMinutes.filter((m) => !presets.includes(m)) as customM}
						<button
							type="button"
							onclick={() => togglePreset(customM)}
							class="px-2.5 py-1 text-xs rounded-lg border bg-[#16A34A] text-white border-[#16A34A] font-medium cursor-pointer"
						>
							{customM} mnt ✕
						</button>
					{/each}
				</div>

				<div class="flex items-center gap-2 pt-1">
					<input
						type="number"
						min="1"
						max="10080"
						bind:value={customMinutesInput}
						placeholder="Menit bebas (mis. 20)"
						class="w-44 px-3 py-1.5 text-xs bg-white border border-[#D1D5DB] rounded-lg focus:outline-hidden focus:border-[#16A34A]"
					/>
					<button
						type="button"
						onclick={addCustomMinute}
						class="px-3 py-1.5 text-xs font-medium text-[#16A34A] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer"
					>
						+ Tambah
					</button>
				</div>

				<label class="flex items-center gap-2 pt-1 text-xs text-[#374151] cursor-pointer">
					<input type="checkbox" bind:checked={notifyOnStart} class="w-3.5 h-3.5 accent-[#16A34A]" />
					<span>Wajib kirim pesan tepat saat jadwal dimulai (0 menit)</span>
				</label>
			</div>

			<!-- Target Kanal Pengiriman -->
			<div class="space-y-2.5 bg-[#F9FAFB] rounded-xl p-4 border border-gray-100">
				<label for="reminder-channel-select" class="block text-xs font-medium text-[#374151]">
					Kanal Pengiriman ke Owner:
				</label>
				<select
					id="reminder-channel-select"
					bind:value={preferredChannel}
					class="w-full px-3 py-2 text-xs bg-white border border-[#D1D5DB] rounded-lg focus:outline-hidden focus:border-[#16A34A]"
				>
					<option value="auto">Otomatis (Utamakan WhatsApp, lalu Telegram)</option>
					<option value="whatsapp">WhatsApp Owner saja</option>
					<option value="telegram">Telegram Owner saja</option>
					<option value="both">Keduanya (WhatsApp & Telegram)</option>
				</select>

				<div class="flex flex-wrap gap-2 pt-1 text-[11px] text-[#6B7280]">
					<span class={`px-2 py-0.5 rounded-full border ${settings.channels?.whatsappConnected ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-gray-100 text-gray-500 border-gray-200'}`}>
						WA: {settings.channels?.whatsappConnected ? (settings.channels.ownerPhone || 'Terhubung') : 'Belum terhubung'}
					</span>
					<span class={`px-2 py-0.5 rounded-full border ${settings.channels?.telegramConnected ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-gray-100 text-gray-500 border-gray-200'}`}>
						Telegram: {settings.channels?.telegramConnected ? (settings.channels.telegramRecipient || 'Terhubung') : 'Belum terhubung'}
					</span>
				</div>
			</div>
		</div>
	{/if}

	<div class="flex justify-end">
		<button
			type="button"
			onclick={handleSave}
			disabled={isSaving}
			class="px-4 py-2 text-xs font-medium text-white bg-[#16A34A] hover:bg-[#15803D] rounded-xl transition-colors cursor-pointer disabled:opacity-60"
		>
			{isSaving ? 'Menyimpan...' : 'Simpan Default Pengingat'}
		</button>
	</div>
</div>
