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

	const channelOptions: { id: ReminderPreferredChannel; title: string; desc: string }[] = [
		{ id: 'auto', title: 'Otomatis', desc: 'Utamakan WhatsApp, cadangan Telegram' },
		{ id: 'whatsapp', title: 'WhatsApp Saja', desc: 'Kirim khusus ke WA Pemilik' },
		{ id: 'telegram', title: 'Telegram Saja', desc: 'Kirim khusus ke Telegram Pemilik' },
		{ id: 'both', title: 'Keduanya', desc: 'Kirim serentak ke WA & Telegram' }
	];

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
				notify_customer_on_decision: notifyCustomerOnDecision
			});
		} finally {
			isSaving = false;
		}
	}
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-5">
	<div class="flex flex-wrap items-start justify-between gap-4 border-b border-[#F3F3EE] pb-4">
		<div class="space-y-1">
			<h2 class="text-sm sm:text-base font-semibold text-[#1F2421]">
				Penerimaan Permohonan Reservasi Pelanggan
			</h2>
			<p class="text-xs text-[#6B726D]">
				Kendalikan apakah asisten WhatsApp &amp; Telegram diizinkan menerima pengajuan janji temu atau pemesanan slot dari pelanggan.
			</p>
		</div>

		<button
			type="button"
			role="switch"
			aria-checked={enabled}
			aria-label="Aktifkan penerimaan permohonan reservasi pelanggan"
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
		<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
			<div class="space-y-3 bg-[#FAF9F6] rounded-xl p-4 border border-[#E5E5DF]">
				<div class="text-xs font-semibold text-[#1F2421]">Alur Notifikasi Reservasi</div>
				<label class="flex items-start gap-2.5 text-xs text-[#1F2421] cursor-pointer">
					<input
						type="checkbox"
						bind:checked={notifyOwner}
						class="mt-0.5 w-4 h-4 accent-[#16A34A] rounded"
					/>
					<span>
						<strong>Beri Tahu Pemilik Usaha</strong>
						<span class="block text-[11px] text-[#6B726D] mt-0.5">
							Kirim ringkasan permohonan baru langsung ke chat Anda.
						</span>
					</span>
				</label>

				<label class="flex items-start gap-2.5 text-xs text-[#1F2421] cursor-pointer">
					<input
						type="checkbox"
						bind:checked={notifyCustomerOnDecision}
						class="mt-0.5 w-4 h-4 accent-[#16A34A] rounded"
					/>
					<span>
						<strong>Konfirmasi Otomatis ke Pelanggan</strong>
						<span class="block text-[11px] text-[#6B726D] mt-0.5">
							Kirim pesan konfirmasi otomatis saat Anda menyetujui atau menolak permohonan di antrean.
						</span>
					</span>
				</label>
			</div>

			<div class="space-y-3 bg-[#FAF9F6] rounded-xl p-4 border border-[#E5E5DF]">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<span class="text-xs font-semibold text-[#1F2421]">Kanal Notifikasi Pemilik Usaha</span>
					<div class="flex flex-wrap gap-1.5 text-[11px] font-mono">
						<span class="px-2 py-0.5 rounded-full border {settings.channels?.whatsappConnected ? 'bg-[#EEF5F0] text-[#1D5E37] border-[#D1E0D3]' : 'bg-gray-100 text-gray-500 border-gray-200'}">
							WA: {settings.channels?.whatsappConnected ? (settings.channels.ownerPhone || 'Terhubung') : 'Belum terhubung'}
						</span>
						<span class="px-2 py-0.5 rounded-full border {settings.channels?.telegramConnected ? 'bg-sky-50 text-sky-700 border-sky-200' : 'bg-gray-100 text-gray-500 border-gray-200'}">
							Telegram: {settings.channels?.telegramConnected ? (settings.channels.telegramRecipient || 'Terhubung') : 'Belum terhubung'}
						</span>
					</div>
				</div>

				<div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
					{#each channelOptions as ch (ch.id)}
						<button
							type="button"
							disabled={!notifyOwner}
							onclick={() => (notifyChannel = ch.id)}
							class="text-left p-2.5 rounded-xl border transition-all cursor-pointer disabled:opacity-50 {notifyChannel === ch.id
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
		<p class="text-xs text-[#6B726D] bg-[#FAF9F6] rounded-xl px-4 py-3 border border-[#E5E5DF] leading-relaxed">
			Saat dinonaktifkan, asisten Admin Toko tidak akan mengarahkan pesan pelanggan menjadi permohonan reservasi jadwal — sesuai untuk toko produk fisik atau saat slot reservasi sedang ditutup.
		</p>
	{/if}

	<div class="flex justify-end">
		<button
			type="button"
			onclick={handleSave}
			disabled={isSaving}
			class="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#1D5E37] rounded-xl transition-colors cursor-pointer disabled:opacity-60"
		>
			{isSaving ? 'Menyimpan...' : 'Simpan Pengaturan Reservasi'}
		</button>
	</div>
</div>
