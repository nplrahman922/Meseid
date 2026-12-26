<script lang="ts">
	import { onDestroy } from 'svelte';
	import QRCode from 'qrcode';
	import {
		fetchWhatsappStatus,
		resetWhatsappSession,
		disconnectWhatsappSession
	} from '../overviewService';
	import WhatsappStatusBox from './WhatsappStatusBox.svelte';
	import WhatsappRiskDetailsCard from './WhatsappRiskDetailsCard.svelte';

	interface Props {
		isOpen: boolean;
		isConnected?: boolean;
		onClose: () => void;
		onConfirm: (data?: { phoneNumber?: string | null }) => void;
	}

	let {
		isOpen,
		isConnected = false,
		onClose,
		onConfirm
	}: Props = $props();

	const SAFE_CONFLICT_MESSAGE =
		'Nomor WhatsApp ini sudah terdaftar dan aktif pada akun bisnis lain di Meseid.';

	let riskAccepted = $state(false);
	let showRiskDetails = $state(false);
	let connectionStatus = $state<'connecting' | 'qr_ready' | 'open' | 'close' | 'logged_out' | 'conflict'>('connecting');
	let connectedPhone = $state<string | null>(null);
	let qrDataUrl = $state<string>('');
	let lastRawQr = $state<string>('');
	let isResetting = $state(false);
	let isDisconnecting = $state(false);
	let manuallyDisconnected = $state(false);
	let autoInitAttempted = $state(false);
	let errorMessage = $state('');
	let pollTimer: any = null;

	async function updateQrImage(rawQr: string) {
		try {
			qrDataUrl = await QRCode.toDataURL(rawQr, {
				width: 320,
				margin: 3,
				errorCorrectionLevel: 'L',
				color: { dark: '#000000', light: '#ffffff' }
			});
		} catch (err: any) {
			console.error('Failed to generate QR data URL:', err);
		}
	}

	async function checkLiveStatus() {
		if (isDisconnecting) return;
		try {
			const res = await fetchWhatsappStatus();
			if (res.success) {
				if (
					(res.status === 'close' || res.status === 'logged_out') &&
					!autoInitAttempted &&
					!manuallyDisconnected &&
					!isResetting
				) {
					autoInitAttempted = true;
					await handleResetSession();
					return;
				}
				connectionStatus = res.status;
				connectedPhone = res.phoneNumber;

				if (res.status === 'open') {
					errorMessage = '';
					manuallyDisconnected = false;
				} else if (res.status === 'conflict') {
					errorMessage = SAFE_CONFLICT_MESSAGE;
				} else if (res.status === 'qr_ready' && res.qr) {
					if (res.qr !== lastRawQr) {
						lastRawQr = res.qr;
						await updateQrImage(res.qr);
					}
					errorMessage = '';
				} else if (res.status === 'close' || res.status === 'logged_out') {
					errorMessage = manuallyDisconnected
						? 'Koneksi bot WhatsApp telah diputuskan. Klik tombol di bawah jika ingin memindai QR baru.'
						: 'Koneksi QR berakhir. Klik tombol di bawah untuk membuat QR Code baru.';
				}
			}
		} catch (err: any) {
			console.error('Failed to poll WhatsApp status:', err);
		}
	}

	function startPolling() {
		stopPolling();
		checkLiveStatus();
		pollTimer = setInterval(checkLiveStatus, 2500);
	}

	function stopPolling() {
		if (pollTimer) {
			clearInterval(pollTimer);
			pollTimer = null;
		}
	}

	$effect(() => {
		if (isOpen) {
			autoInitAttempted = false;
			manuallyDisconnected = false;
			startPolling();
		} else {
			stopPolling();
		}
	});

	onDestroy(() => {
		stopPolling();
	});

	async function handleResetSession() {
		if (isResetting || isDisconnecting) return;
		isResetting = true;
		manuallyDisconnected = false;
		connectionStatus = 'connecting';
		qrDataUrl = '';
		lastRawQr = '';
		errorMessage = '';

		try {
			const res = await resetWhatsappSession();
			if (!res.success) {
				errorMessage = res.error || 'Gagal memulai ulang sesi WhatsApp.';
			}
			await checkLiveStatus();
		} catch (err: any) {
			errorMessage = err.message || 'Terjadi kesalahan saat memulai ulang sesi.';
		} finally {
			isResetting = false;
		}
	}

	async function handleDisconnectSession() {
		if (isDisconnecting || isResetting) return;
		isDisconnecting = true;
		manuallyDisconnected = true;
		autoInitAttempted = true;
		errorMessage = '';

		try {
			const res = await disconnectWhatsappSession();
			if (!res.success) {
				errorMessage = res.error || 'Gagal memutuskan koneksi bot WhatsApp.';
			} else {
				connectionStatus = 'close';
				connectedPhone = null;
				qrDataUrl = '';
				lastRawQr = '';
				errorMessage = 'Koneksi bot WhatsApp berhasil diputuskan.';
			}
		} catch (err: any) {
			errorMessage = err.message || 'Terjadi kesalahan saat memutuskan koneksi bot.';
		} finally {
			isDisconnecting = false;
		}
	}

	function handleContinue() {
		if (!riskAccepted) return;
		onConfirm({ phoneNumber: connectedPhone });
		onClose();
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			onClose();
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

{#if isOpen}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200"
		role="dialog"
		aria-modal="true"
		aria-labelledby="whatsapp-modal-title"
	>
		<button
			type="button"
			class="fixed inset-0 w-full h-full cursor-default bg-transparent -z-10"
			onclick={onClose}
			aria-label="Close modal backdrop"
		></button>

		<div
			class="relative w-full max-w-[500px] max-h-[92vh] overflow-y-auto bg-white rounded-[28px] border border-neutral-200 p-6 sm:p-8 shadow-2xl flex flex-col items-center font-intel select-none"
		>
			<button
				type="button"
				onclick={onClose}
				class="absolute top-4 right-5 p-1 text-neutral-400 hover:text-neutral-700 cursor-pointer rounded-lg"
				aria-label="Tutup modal"
			>
				<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<line x1="18" y1="6" x2="6" y2="18" />
					<line x1="6" y1="6" x2="18" y2="18" />
				</svg>
			</button>

			<h2 id="whatsapp-modal-title" class="text-xl sm:text-2xl text-[#111111] font-normal text-center mb-1 tracking-tight">
				Hubungkan Bot WhatsApp Toko
			</h2>
			<p class="text-xs text-neutral-500 text-center mb-3">
				Tautkan nomor WhatsApp khusus bisnis Anda untuk menangani pesan pelanggan secara otomatis
			</p>

			<WhatsappStatusBox
				{connectionStatus}
				{connectedPhone}
				{qrDataUrl}
				{isResetting}
				{isDisconnecting}
				{manuallyDisconnected}
				{errorMessage}
				conflictMessage={SAFE_CONFLICT_MESSAGE}
				onReset={handleResetSession}
				onDisconnect={handleDisconnectSession}
			/>

			<div class="w-full text-left text-xs sm:text-[13px] text-[#111111] leading-relaxed space-y-1.5 my-2">
				<p class="font-normal mb-1">Langkah Menghubungkan:</p>
				<p>1. Gunakan Nomor Khusus: Kami sangat menyarankan memakai nomor WhatsApp kedua khusus operasional bot toko, bukan nomor pribadi utama Anda.</p>
				<p>2. Buka WhatsApp di ponsel Anda.</p>
				<p>3. Ketuk Pengaturan (iOS) atau ikon titik tiga (Android) &gt; Perangkat Tertaut.</p>
				<p>4. Ketuk Tautkan Perangkat dan arahkan kamera ke kode QR di layar ini.</p>
				<div class="pt-1.5">
					<button
						type="button"
						onclick={() => (showRiskDetails = !showRiskDetails)}
						class="text-xs text-[#EF4444] hover:text-[#DC2626] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer select-none"
						aria-expanded={showRiskDetails}
					>
						<span>Baca Risiko Koneksi Tidak Resmi</span>
						<span class="text-[11px] underline">({showRiskDetails ? 'Sembunyikan rincian' : 'Lihat rincian'})</span>
					</button>
				</div>
			</div>

			{#if showRiskDetails}
				<WhatsappRiskDetailsCard onClose={() => (showRiskDetails = false)} />
			{/if}

			<p class="text-[11px] sm:text-xs text-neutral-500 text-center px-2 mt-2 mb-1 leading-normal select-none">
				Dengan mencentang kotak di bawah ini, Anda menyatakan telah memahami seluruh risiko tersebut dan menggunakan layanan atas tanggung jawab Anda sendiri.
			</p>

			<button
				type="button"
				class="w-full bg-[#EF4444] hover:bg-[#dc2626] text-white rounded-xl px-4 py-3 text-xs sm:text-[13px] font-intel flex items-center justify-between gap-3 shadow-xs my-2 cursor-pointer transition-colors text-left shrink-0"
				onclick={() => (riskAccepted = !riskAccepted)}
				onkeydown={(e) => e.key === ' ' && (riskAccepted = !riskAccepted)}
				role="checkbox"
				aria-checked={riskAccepted}
			>
				<span class="leading-snug font-medium flex-1">
					Saya memahami risiko penggunaan koneksi tidak resmi sebelum memindai QR.
				</span>
				<span
					class="w-5 h-5 rounded-md border-2 border-white flex items-center justify-center transition-colors shrink-0 select-none {riskAccepted ? 'bg-white text-[#EF4444]' : 'bg-white/10 text-transparent'}"
				>
					{#if riskAccepted}
						<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<polyline points="20 6 9 17 4 12" />
						</svg>
					{/if}
				</span>
			</button>

			<div class="w-full flex flex-col items-center justify-center pt-3 pb-2">
				<button
					type="button"
					onclick={handleContinue}
					disabled={!riskAccepted}
					class="inline-flex items-center gap-1.5 text-sm font-intel transition-colors select-none {riskAccepted ? 'text-[#5FD068] hover:text-[#1ED10E] cursor-pointer' : 'text-neutral-300 cursor-not-allowed'}"
					title={riskAccepted ? 'Klik untuk melanjutkan' : 'Harap centang kotak konfirmasi risiko di atas untuk melanjutkan'}
				>
					<span>Klik di sini untuk melanjutkan</span>
					<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<line x1="5" y1="12" x2="19" y2="12" />
						<polyline points="12 5 19 12 12 19" />
					</svg>
				</button>
				{#if !riskAccepted}
					<span class="text-[11px] text-neutral-400 mt-1 select-none text-center">
						* Harap centang kotak konfirmasi di atas untuk melanjutkan
					</span>
				{/if}
			</div>
		</div>
	</div>
{/if}
