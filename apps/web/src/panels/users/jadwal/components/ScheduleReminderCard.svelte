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

	const channelOptions: { id: ReminderPreferredChannel; title: string; desc: string }[] = [
		{ id: 'auto', title: 'Otomatis', desc: 'Utamakan WhatsApp, cadangan Telegram' },
		{ id: 'whatsapp', title: 'WhatsApp Saja', desc: 'Kirim khusus ke WA Pemilik' },
		{ id: 'telegram', title: 'Telegram Saja', desc: 'Kirim khusus ke Telegram Pemilik' },
		{ id: 'both', title: 'Keduanya', desc: 'Kirim serentak ke WA & Telegram' }
	];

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
				preferred_channel: preferredChannel
			});
		} finally {
			isSaving = false;
		}
	}

	let allDisplayMinutes = $derived(
		Array.from(new Set([...presets, ...leadMinutes])).sort((a, b) => a - b)
	);
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-5">
	<div class="flex flex-wrap items-start justify-between gap-4 border-b border-[#F3F3EE] pb-4">
		<div class="space-y-1">
			<div class="flex flex-wrap items-center gap-2">
				<h2 class="text-sm sm:text-base font-semibold text-[#1F2421]">
					Pengingat Agenda Otomatis
				</h2>
				<span class="text-[11px] font-mono px-2.5 py-0.5 rounded-full border border-[#E5E5DF] bg-[#FAF9F6] text-[#6B726D]">
					Pengaturan Bawaan
				</span>
			</div>
			<p class="text-xs text-[#6B726D]">
				Berlaku secara otomatis untuk seluruh agenda yang tidak memiliki pengaturan waktu pengingat khusus.
			</p>
		</div>

		<button
			type="button"
			role="switch"
			aria-checked={enabled}
			aria-label="Aktifkan pengingat agenda otomatis"
			onclick={() => (enabled = !enabled)}
			class="inline-flex items-center gap-2.5 cursor-pointer select-none shrink-0"
		>
			<span
				class="relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 {enabled
					? 'bg-[#16A34A]'
					: 'bg-gray-300'}"
			>
				<span
					class="inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform duration-200 {enabled
						? 'translate-x-5'
						: 'translate-x-0'}"
				></span>
			</span>
			<span class="text-xs font-semibold text-[#1F2421]">{enabled ? 'Aktif' : 'Nonaktif'}</span>
		</button>
	</div>

	{#if enabled}
		<div class="space-y-4">
			<!-- Waktu Pengingat Sebelum Acara -->
			<div class="rounded-xl border border-[#E5E5DF] bg-[#FAF9F6] p-4 space-y-3">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<span class="text-xs font-semibold text-[#1F2421]">Waktu Pengingat Sebelum Acara</span>
					<span class="text-[11px] font-mono text-[#6B726D]">Pilih satu atau lebih jadwal kirim</span>
				</div>

				<div class="flex flex-wrap items-center gap-2">
					{#each allDisplayMinutes as minVal (minVal)}
						{@const isSelected = leadMinutes.includes(minVal)}
						{@const isCustom = !presets.includes(minVal)}
						<button
							type="button"
							onclick={() => togglePreset(minVal)}
							class="px-3 py-1.5 text-xs rounded-lg border transition-colors cursor-pointer whitespace-nowrap {isSelected
								? 'bg-[#16A34A] text-white border-[#16A34A] font-semibold'
								: 'bg-white text-[#374151] border-[#D1D5DB] hover:border-[#16A34A]/60'}"
						>
							{minVal} menit{isCustom && isSelected ? ' ✕' : ''}
						</button>
					{/each}
				</div>

				<div class="flex flex-wrap items-center justify-between gap-3 pt-1">
					<div class="flex items-center gap-2">
						<input
							type="number"
							min="1"
							max="10080"
							bind:value={customMinutesInput}
							placeholder="Durasi lain (menit)"
							class="w-44 px-3 py-1.5 text-xs bg-white border border-[#D1D5DB] rounded-lg focus:outline-hidden focus:border-[#16A34A]"
						/>
						<button
							type="button"
							onclick={addCustomMinute}
							class="shrink-0 whitespace-nowrap px-3.5 py-1.5 text-xs font-semibold text-[#1D5E37] bg-[#EEF5F0] hover:bg-[#D1E0D3] border border-[#D1E0D3] rounded-lg cursor-pointer transition-colors"
						>
							+ Tambah
						</button>
					</div>

					<label class="inline-flex items-center gap-2 text-xs text-[#374151] cursor-pointer select-none">
						<input type="checkbox" bind:checked={notifyOnStart} class="w-4 h-4 accent-[#16A34A] rounded" />
						<span>Kirim notifikasi tambahan tepat saat agenda dimulai (0 menit)</span>
					</label>
				</div>
			</div>

			<!-- Kanal Tujuan Pengiriman -->
			<div class="rounded-xl border border-[#E5E5DF] bg-[#FAF9F6] p-4 space-y-3">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<span class="text-xs font-semibold text-[#1F2421]">Kanal Tujuan Pengiriman ke Pemilik Usaha</span>
					<div class="flex flex-wrap items-center gap-2 text-[11px] font-mono">
						<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border {settings.channels?.whatsappConnected ? 'bg-[#EEF5F0] text-[#1D5E37] border-[#D1E0D3]' : 'bg-gray-100 text-gray-500 border-gray-200'}">
							WhatsApp: {settings.channels?.whatsappConnected ? (settings.channels.ownerPhone || 'Terhubung') : 'Belum terhubung'}
						</span>
						<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border {settings.channels?.telegramConnected ? 'bg-sky-50 text-sky-700 border-sky-200' : 'bg-gray-100 text-gray-500 border-gray-200'}">
							Telegram: {settings.channels?.telegramConnected ? (settings.channels.telegramRecipient || 'Terhubung') : 'Belum terhubung'}
						</span>
					</div>
				</div>

				<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
					{#each channelOptions as ch (ch.id)}
						<button
							type="button"
							onclick={() => (preferredChannel = ch.id)}
							class="text-left p-3 rounded-xl border transition-all cursor-pointer {preferredChannel === ch.id
								? 'border-[#16A34A] bg-[#EEF5F0] ring-1 ring-[#16A34A]'
								: 'border-[#E5E5DF] bg-white hover:border-[#D1D5DB]'}"
						>
							<div class="font-semibold text-[#1F2421]">{ch.title}</div>
							<div class="text-[11px] text-[#6B726D] mt-0.5 leading-snug">{ch.desc}</div>
						</button>
					{/each}
				</div>
			</div>
		</div>
	{:else}
		<div class="text-xs text-[#6B726D] bg-[#FAF9F6] rounded-xl px-4 py-3 border border-[#E5E5DF]">
			Pengingat otomatis bawaan sedang dinonaktifkan. Anda tetap dapat mengatur pengingat secara manual pada masing-masing agenda.
		</div>
	{/if}

	<div class="flex flex-wrap items-center justify-between gap-3">
		<span class="text-[11px] text-[#6B726D]">Perubahan berlaku pada agenda baru maupun agenda mendatang yang belum memiliki pengingat khusus.</span>
		<button
			type="button"
			onclick={handleSave}
			disabled={isSaving}
			class="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#1D5E37] rounded-xl transition-colors cursor-pointer disabled:opacity-60"
		>
			{isSaving ? 'Menyimpan...' : 'Simpan Pengaturan Pengingat'}
		</button>
	</div>
</div>
