<script lang="ts">
	interface Props {
		connectionStatus: 'connecting' | 'qr_ready' | 'open' | 'close' | 'logged_out' | 'conflict';
		connectedPhone: string | null;
		qrDataUrl: string;
		isResetting: boolean;
		isDisconnecting: boolean;
		manuallyDisconnected: boolean;
		errorMessage: string;
		conflictMessage: string;
		onReset: () => void;
		onDisconnect: () => void;
	}

	let {
		connectionStatus,
		connectedPhone,
		qrDataUrl,
		isResetting,
		isDisconnecting,
		manuallyDisconnected,
		errorMessage,
		conflictMessage,
		onReset,
		onDisconnect
	}: Props = $props();
</script>

<div class="w-full rounded-2xl border-2 border-[#5E9375] bg-white p-4 sm:p-5 flex flex-col items-center my-2 shadow-xs shrink-0 overflow-hidden">
	{#if connectionStatus === 'open'}
		<div class="flex flex-col items-center text-center space-y-2.5 py-4 animate-in fade-in duration-300">
			<div class="w-14 h-14 rounded-full bg-emerald-100 border-2 border-emerald-500 text-emerald-600 flex items-center justify-center shadow-xs">
				<svg class="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<polyline points="20 6 9 17 4 12" />
				</svg>
			</div>
			<div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium">
				<span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
				<span>Berhasil terhubung</span>
			</div>
			<p class="text-base font-semibold text-neutral-900 tracking-tight">
				+{connectedPhone || 'Bot WhatsApp Toko'}
			</p>
			<p class="text-xs text-neutral-500 max-w-[320px]">
				Bot WhatsApp toko Anda telah aktif dan siap menangani percakapan pelanggan.
			</p>

			<div class="pt-2 flex flex-wrap items-center justify-center gap-2">
				<button
					type="button"
					onclick={onReset}
					disabled={isResetting || isDisconnecting}
					class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-50 text-xs text-neutral-700 font-medium transition-colors cursor-pointer disabled:opacity-50"
				>
					<svg class="w-3.5 h-3.5 {isResetting ? 'animate-spin' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M21 12a9 9 0 1 1-2.64-6.36" />
						<polyline points="21 3 21 9 15 9" />
					</svg>
					<span>{isResetting ? 'Mereset...' : 'Ganti Nomor (QR Baru)'}</span>
				</button>
				<button
					type="button"
					onclick={onDisconnect}
					disabled={isDisconnecting || isResetting}
					class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-xs text-red-600 font-medium transition-colors cursor-pointer disabled:opacity-50"
				>
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
						<line x1="12" y1="2" x2="12" y2="12" />
					</svg>
					<span>{isDisconnecting ? 'Memutuskan...' : 'Putuskan Bot'}</span>
				</button>
			</div>
		</div>

	{:else if connectionStatus === 'qr_ready' && qrDataUrl}
		<div class="flex flex-col items-center text-center space-y-2.5">
			<div class="p-2.5 bg-white rounded-xl shadow-xs border border-neutral-100">
				<img src={qrDataUrl} alt="Kode QR WhatsApp Langsung" class="w-56 h-56 sm:w-60 sm:h-60 object-contain" />
			</div>
			<div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-medium">
				<span class="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
				<span>Siap dipindai</span>
			</div>
			<p class="text-xs text-neutral-500 leading-snug max-w-[280px]">
				Arahkan kamera WhatsApp Anda ke kode QR ini. Kode akan diperbarui otomatis.
			</p>
			<button
				type="button"
				onclick={onDisconnect}
				disabled={isDisconnecting}
				class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-xs text-red-600 font-medium transition-colors cursor-pointer disabled:opacity-50"
			>
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
					<line x1="12" y1="2" x2="12" y2="12" />
				</svg>
				<span>{isDisconnecting ? 'Memutuskan...' : 'Batalkan & Putus Sesi'}</span>
			</button>
		</div>

	{:else if connectionStatus === 'connecting' || isResetting}
		<div class="flex flex-col items-center text-center space-y-3 py-10 animate-in fade-in duration-200">
			<div class="w-10 h-10 border-3 border-emerald-200 border-t-emerald-600 rounded-full animate-spin"></div>
			<div class="inline-flex items-center gap-1.5 text-xs text-neutral-600 font-medium">
				<span>Menghubungkan ke WhatsApp...</span>
			</div>
			<p class="text-xs text-neutral-400 max-w-[280px]">
				Sedang membangun koneksi aman dengan layanan WhatsApp, mohon tunggu sebentar.
			</p>
		</div>

	{:else if connectionStatus === 'conflict'}
		<div class="flex flex-col items-center text-center space-y-3 py-6 animate-in fade-in duration-200">
			<div class="w-12 h-12 rounded-full bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center shadow-xs">
				<svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
					<line x1="12" y1="9" x2="12" y2="13" />
					<line x1="12" y1="17" x2="12.01" y2="17" />
				</svg>
			</div>
			<div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-semibold">
				<span>Nomor Sudah Terdaftar</span>
			</div>
			<p class="text-xs text-neutral-800 font-medium max-w-[320px]">
				{conflictMessage}
			</p>
			<p class="text-[11px] text-neutral-500 max-w-[320px] leading-relaxed">
				Notifikasi keamanan telah dikirimkan ke nomor WhatsApp tersebut. Jika ini benar nomor Anda, silakan putuskan sambungan dari akun lama terlebih dahulu.
			</p>
			<div class="flex flex-wrap items-center justify-center gap-2 pt-1">
				<button
					type="button"
					onclick={onReset}
					disabled={isResetting || isDisconnecting}
					class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#5E9375] hover:bg-[#4eb856] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
				>
					<svg class="w-3.5 h-3.5 {isResetting ? 'animate-spin' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M21 12a9 9 0 1 1-2.64-6.36" />
						<polyline points="21 3 21 9 15 9" />
					</svg>
					<span>{isResetting ? 'Memulai Ulang...' : 'Coba Scan Ulang (Nomor Lain)'}</span>
				</button>
				<button
					type="button"
					onclick={onDisconnect}
					disabled={isDisconnecting || isResetting}
					class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-600 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
				>
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
						<line x1="12" y1="2" x2="12" y2="12" />
					</svg>
					<span>{isDisconnecting ? 'Memutuskan...' : 'Putuskan Sesi'}</span>
				</button>
			</div>
		</div>

	{:else}
		<div class="flex flex-col items-center text-center space-y-3 py-6 animate-in fade-in duration-200">
			<div class="w-12 h-12 rounded-full bg-red-50 text-red-500 border border-red-200 flex items-center justify-center">
				<svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
			</div>
			<div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-50 border border-red-200 text-red-600 text-xs font-medium">
				<span>{manuallyDisconnected ? 'Koneksi Diputuskan' : 'Sesi QR Berakhir'}</span>
			</div>
			<p class="text-xs text-neutral-500 max-w-[300px]">
				{errorMessage || 'Kode QR sebelumnya telah kedaluwarsa. Muat ulang untuk membuat kode baru.'}
			</p>
			<button type="button" onclick={onReset} disabled={isResetting} class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-medium transition-colors cursor-pointer">
				<svg class="w-3.5 h-3.5 {isResetting ? 'animate-spin' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36" /><polyline points="21 3 21 9 15 9" /></svg>
				<span>{isResetting ? 'Memulai ulang...' : 'Muat Ulang & Buat QR Baru'}</span>
			</button>
		</div>
	{/if}
</div>
