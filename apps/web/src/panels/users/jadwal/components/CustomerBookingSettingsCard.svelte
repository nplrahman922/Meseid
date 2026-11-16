<script lang="ts">
	import type { BookingSettingsState, ReminderPreferredChannel } from '../jadwal.types';

	interface Props {
		settings: BookingSettingsState;
		onSave: (next: Partial<BookingSettingsState>) => Promise<void>;
	}

	let { settings, onSave }: Props = $props();

	let enabled = $state(false);
	let notifyOwner = $state(true);
	let notifyChannel = $state<ReminderPreferredChannel>('auto');
	let notifyCustomerOnDecision = $state(true);
	let isSaving = $state(false);

	$effect(() => {
		enabled = settings.enabled;
		notifyOwner = settings.notify_owner;
		notifyChannel = settings.notify_channel;
		notifyCustomerOnDecision = settings.notify_customer_on_decision;
	});

	async function handleSave() {
		try {
			isSaving = true;
			await onSave({
				enabled,
				notify_owner: notifyOwner,
				notify_channel: notifyChannel,
				notify_customer_on_decision: notifyCustomerOnDecision,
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
				Booking Jadwal dari Tamu / Pelanggan
			</h2>
			<p class="text-xs text-[#6B7280] mt-0.5">
				Aktifkan jika bot boleh menerima permintaan reservasi/janji temu via WhatsApp atau Telegram.
			</p>
		</div>

		<label class="inline-flex items-center gap-2 cursor-pointer select-none">
			<input type="checkbox" bind:checked={enabled} class="w-4 h-4 accent-[#16A34A] rounded" />
			<span class="text-xs font-medium text-[#111111]">{enabled ? 'Aktif' : 'Nonaktif'}</span>
		</label>
	</div>

	{#if enabled}
		<div class="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
			<div class="space-y-3 bg-[#F9FAFB] rounded-xl p-4 border border-gray-100">
				<label class="flex items-start gap-2.5 text-xs text-[#111111] cursor-pointer">
					<input
						type="checkbox"
						bind:checked={notifyOwner}
						class="mt-0.5 w-3.5 h-3.5 accent-[#16A34A]"
					/>
					<span>
						<strong>Notifikasi ke WhatsApp / Telegram Owner</strong>
						<span class="block text-[11px] text-[#6B7280] mt-0.5">
							Bot asisten langsung mengabari Anda saat ada pelanggan baru yang membooking jadwal.
						</span>
					</span>
				</label>

				<label class="flex items-start gap-2.5 text-xs text-[#111111] cursor-pointer">
					<input
						type="checkbox"
						bind:checked={notifyCustomerOnDecision}
						class="mt-0.5 w-3.5 h-3.5 accent-[#16A34A]"
					/>
					<span>
						<strong>Kabari Pelanggan Saat Disetujui / Ditolak</strong>
						<span class="block text-[11px] text-[#6B7280] mt-0.5">
							Kirim konfirmasi otomatis ke chat pelanggan begitu Anda menekan Setujui atau Tolak di bawah.
						</span>
					</span>
				</label>
			</div>

			<div class="space-y-2.5 bg-[#F9FAFB] rounded-xl p-4 border border-gray-100">
				<label for="booking-notify-channel" class="block text-xs font-medium text-[#374151]">
					Kanal Notifikasi Owner:
				</label>
				<select
					id="booking-notify-channel"
					bind:value={notifyChannel}
					disabled={!notifyOwner}
					class="w-full px-3 py-2 text-xs bg-white border border-[#D1D5DB] rounded-lg focus:outline-hidden focus:border-[#16A34A] disabled:opacity-60"
				>
					<option value="auto">Otomatis (Utamakan WhatsApp, lalu Telegram)</option>
					<option value="whatsapp">WhatsApp Owner saja</option>
					<option value="telegram">Telegram Owner saja</option>
					<option value="both">Keduanya (WhatsApp & Telegram)</option>
				</select>

				<div class="flex flex-wrap gap-2 pt-1 text-[11px] text-[#6B7280]">
					<span class={`px-2 py-0.5 rounded-full border ${settings.channels?.whatsappConnected ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-gray-100 text-gray-500 border-gray-200'}`}>
						WA Owner: {settings.channels?.whatsappConnected ? (settings.channels.ownerPhone || 'Nomor belum diisi di Profil') : 'Belum terhubung'}
					</span>
					<span class={`px-2 py-0.5 rounded-full border ${settings.channels?.telegramConnected ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-gray-100 text-gray-500 border-gray-200'}`}>
						Telegram: {settings.channels?.telegramConnected ? (settings.channels.telegramRecipient || 'Terhubung') : 'Belum terhubung'}
					</span>
				</div>
			</div>
		</div>
	{:else}
		<p class="text-xs text-[#6B7280] bg-[#F9FAFB] rounded-xl px-4 py-3 border border-gray-100">
			Saat nonaktif, bot Admin Toko tidak akan mencegat kata seperti "booking" atau "pesan slot" menjadi janji temu jadwal — cocok untuk toko produk fisik atau saat slot reservasi sedang ditutup.
		</p>
	{/if}

	<div class="flex justify-end">
		<button
			type="button"
			onclick={handleSave}
			disabled={isSaving}
			class="px-4 py-2 text-xs font-medium text-white bg-[#16A34A] hover:bg-[#15803D] rounded-xl transition-colors cursor-pointer disabled:opacity-60"
		>
			{isSaving ? 'Menyimpan...' : 'Simpan Pengaturan Booking'}
		</button>
	</div>
</div>
