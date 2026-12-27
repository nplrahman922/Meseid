<script lang="ts">
	import { onDestroy } from 'svelte';
	import QRCode from 'qrcode';
	import type { WhatsAppChannelState } from '../kanal.types';
	import { reconnectWhatsapp, disconnectWhatsapp } from '../kanal-bot.service';
	import WhatsAppChangePhoneModal from './WhatsAppChangePhoneModal.svelte';

	interface Props {
		channelState: WhatsAppChannelState;
		onStatusRefresh?: () => void;
	}

	let { channelState = $bindable(), onStatusRefresh }: Props = $props();

	let isProcessing = $state(false);
	let errorMessage = $state('');
	let qrDataUrl = $state('');
	let lastRawQr = $state('');
	let isChangePhoneModalOpen = $state(false);

	// Update QR Data URL whenever raw QR changes
	$effect(() => {
		if (channelState.status === 'qr_ready' && channelState.qrDataUrl && channelState.qrDataUrl !== lastRawQr) {
			lastRawQr = channelState.qrDataUrl;
			QRCode.toDataURL(channelState.qrDataUrl, {
				width: 320,
				margin: 3,
				errorCorrectionLevel: 'L',
				color: { dark: '#000000', light: '#ffffff' }
			}).then((url) => {
				qrDataUrl = url;
			}).catch((e) => console.error('Failed to generate QR data URL:', e));
		}
	});

	async function handleReconnect() {
		if (isProcessing) return;
		isProcessing = true;
		errorMessage = '';
		channelState.status = 'connecting';

		try {
			const res = await reconnectWhatsapp();
			if (!res.success) {
				errorMessage = res.error || 'Gagal mereset sesi WhatsApp.';
			}
			if (onStatusRefresh) onStatusRefresh();
		} catch (err: any) {
			errorMessage = err.message || 'Terjadi kesalahan jaringan.';
		} finally {
			isProcessing = false;
		}
	}

	async function handleDisconnect() {
		if (isProcessing) return;
		isProcessing = true;
		errorMessage = '';

		try {
			const res = await disconnectWhatsapp();
			if (!res.success) {
				errorMessage = res.error || 'Gagal memutuskan koneksi WhatsApp.';
			} else {
				channelState.status = 'disconnected';
				channelState.phoneNumber = null;
			}
			if (onStatusRefresh) onStatusRefresh();
		} catch (err: any) {
			errorMessage = err.message || 'Terjadi kesalahan saat memutuskan sesi.';
		} finally {
			isProcessing = false;
		}
	}

	function handlePhoneChangeSuccess(newPhone: string) {
		channelState.ownerPhone = newPhone;
		channelState.ownerPhoneVerified = true;
		if (onStatusRefresh) onStatusRefresh();
	}
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-5 shadow-xs">
	<!-- Card Title & Status Badge -->
	<div class="flex items-center justify-between">
		<h2 class="text-base sm:text-lg font-inter font-medium text-[#1F2421]">WhatsApp</h2>
		{#if channelState.status === 'connected'}
			<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-inter font-medium bg-[#EAEFE9] text-[#1D5E37] border border-[#D1E0D3]">
				<span class="w-1.5 h-1.5 rounded-full bg-[#1D5E37]"></span>
				Terhubung
			</span>
		{:else if channelState.status === 'connecting' || channelState.status === 'qr_ready'}
			<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-inter font-medium bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]">
				<span class="w-1.5 h-1.5 rounded-full bg-[#F59E0B] animate-pulse"></span>
				{channelState.status === 'qr_ready' ? 'Menunggu Scan' : 'Menghubungkan...'}
			</span>
		{:else if channelState.status === 'conflict'}
			<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-inter font-medium bg-[#FEF2F2] text-[#EF4444] border border-[#FCA5A5]">
				<span class="w-1.5 h-1.5 rounded-full bg-[#EF4444]"></span>
				Konflik Akun
			</span>
		{:else}
			<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-inter font-medium bg-[#FEF2F2] text-[#EF4444] border border-[#FCA5A5]">
				<span class="w-1.5 h-1.5 rounded-full bg-[#EF4444]"></span>
				Terputus
			</span>
		{/if}
	</div>

	<!-- Connected Account Text -->
	<div class="text-xs sm:text-sm font-inter text-[#4B5563]">
		{#if channelState.status === 'connected' && channelState.phoneNumber}
			{channelState.businessName} · Nomor bot <span class="font-semibold text-[#1F2421]">+{channelState.phoneNumber}</span>
		{:else}
			{channelState.businessName} · Bot WhatsApp Toko
		{/if}
	</div>

	<!-- QR Area or Active State -->
	{#if channelState.status === 'connected'}
		<div class="w-full bg-[#EEF5F0] border border-[#D1E0D3] rounded-xl py-8 flex flex-col items-center justify-center text-center space-y-2">
			<div class="w-10 h-10 rounded-full bg-[#D1E0D3] flex items-center justify-center text-[#16A34A]">
				<svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
					<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
				</svg>
			</div>
			<div class="text-xs sm:text-sm font-inter font-medium text-[#166534]">
				Bot WhatsApp Aktif & Siap Menerima Pesan
			</div>
			<p class="text-[11px] font-inter text-[#1D5E37] max-w-sm">
				Bot siap melayani chat pelanggan, pencatatan transaksi kas, dan pembacaan struk belanja.
			</p>
		</div>
	{:else if channelState.status === 'qr_ready' && qrDataUrl}
		<div class="w-full bg-[#FAF9F6] border border-[#E5E5DF] rounded-xl py-6 flex flex-col items-center justify-center text-center space-y-3">
			<div class="p-2.5 bg-white rounded-xl border border-[#E5E5DF] shadow-xs">
				<img src={qrDataUrl} alt="Scan QR WhatsApp" class="w-56 h-56 object-contain" />
			</div>
			<p class="text-xs font-inter text-[#4B5563] max-w-xs leading-relaxed">
				Buka WhatsApp di HP Anda &gt; <b>Perangkat Tertaut</b> &gt; <b>Tautkan Perangkat</b> lalu scan QR di atas.
			</p>
		</div>
	{:else}
		<div class="w-full bg-[#FAF9F6] border border-[#E5E5DF] rounded-xl py-10 flex flex-col items-center justify-center text-center space-y-2">
			<div class="text-xs sm:text-sm font-inter tracking-widest text-[#6B726D]">
				[ QR CODE ]
			</div>
			<p class="text-[11px] font-inter text-[#8A918C] max-w-xs">
				{channelState.status === 'connecting' ? 'Menyiapkan kode QR WhatsApp...' : 'Klik "Hubungkan ulang" untuk menghasilkan QR Code baru.'}
			</p>
		</div>
	{/if}

	{#if errorMessage || channelState.status === 'conflict'}
		<div class="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FCA5A5] text-xs font-inter text-[#EF4444] leading-relaxed">
			{errorMessage || 'Nomor WhatsApp ini sudah terdaftar dan aktif pada akun bisnis lain di Meseid.'}
		</div>
	{/if}

	<!-- Action Buttons -->
	<div class="flex flex-wrap items-center gap-3">
		<button
			type="button"
			disabled={isProcessing}
			onclick={handleReconnect}
			class="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-inter font-medium text-[#1F2421] bg-white border border-[#DCDCD5] rounded-xl hover:bg-[#F3F3EE] transition-colors cursor-pointer disabled:opacity-50"
		>
			<svg class="w-3.5 h-3.5 {isProcessing ? 'animate-spin' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M21 12a9 9 0 1 1-2.64-6.36" />
				<polyline points="21 3 21 9 15 9" />
			</svg>
			<span>{isProcessing ? 'Memproses...' : 'Hubungkan ulang'}</span>
		</button>
		{#if channelState.status === 'connected' || channelState.status === 'qr_ready' || channelState.status === 'connecting' || channelState.status === 'conflict'}
			<button
				type="button"
				disabled={isProcessing}
				onclick={handleDisconnect}
				class="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-inter font-medium text-[#EF4444] bg-white border border-[#FCA5A5] rounded-xl hover:bg-[#FEF2F2] transition-colors cursor-pointer disabled:opacity-50"
			>
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
					<line x1="12" y1="2" x2="12" y2="12" />
				</svg>
				<span>Putuskan koneksi</span>
			</button>
		{/if}
	</div>

	<!-- Verified Owner Contact Status Footer -->
	<div class="pt-4 border-t border-[#F3F3EE] flex items-center justify-between text-xs font-inter gap-2">
		<div class="flex items-center gap-1.5 flex-wrap">
			<span class="text-[#6B726D]">Nomor Pribadi Owner:</span>
			{#if channelState.ownerPhone}
				<span class="inline-flex items-center gap-1 text-[#1D5E37] font-medium">
					<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
					</svg>
					+{channelState.ownerPhone} (Terverifikasi)
				</span>
			{:else}
				<span class="text-[#EF4444] font-medium">Belum Terverifikasi</span>
			{/if}
		</div>
		<button
			type="button"
			onclick={() => (isChangePhoneModalOpen = true)}
			class="px-2.5 py-1 text-xs font-inter font-medium text-[#1D5E37] hover:text-[#0A4D1F] hover:bg-[#EAEFE9] rounded-lg transition-colors cursor-pointer border border-[#D1E0D3] shrink-0"
		>
			{channelState.ownerPhone ? 'Ganti Nomor' : 'Verifikasi Nomor'}
		</button>
	</div>
</div>

<WhatsAppChangePhoneModal
	isOpen={isChangePhoneModalOpen}
	currentPhone={channelState.ownerPhone}
	onClose={() => (isChangePhoneModalOpen = false)}
	onSuccess={handlePhoneChangeSuccess}
/>
