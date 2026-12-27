<script lang="ts">
	import type { TelegramChannelState } from '../kanal.types';
	import { testTelegramConnection, disconnectTelegram } from '../kanal-bot.service';
	import TelegramTokenModal from './TelegramTokenModal.svelte';
	import TelegramOwnerOtpModal from './TelegramOwnerOtpModal.svelte';

	interface Props {
		channelState: TelegramChannelState;
		onStatusRefresh?: () => void;
	}

	let { channelState = $bindable(), onStatusRefresh }: Props = $props();

	let isTesting = $state(false);
	let isDisconnecting = $state(false);
	let isTokenModalOpen = $state(false);
	let isOwnerOtpModalOpen = $state(false);
	let testFeedback = $state<{ type: 'success' | 'error'; message: string } | null>(null);

	async function handleTest() {
		if (isTesting) return;
		isTesting = true;
		testFeedback = null;

		try {
			const res = await testTelegramConnection();
			if (res.success && res.healthy) {
				channelState.webhookStatus = 'healthy';
				channelState.webhookDetail = `Bot @${res.bot?.username || channelState.botUsername} aktif dan merespons dengan baik`;
				testFeedback = {
					type: 'success',
					message: `Koneksi aktif! Bot @${res.bot?.username || 'Telegram'} berhasil merespons.`
				};
			} else {
				channelState.webhookStatus = 'error';
				channelState.webhookDetail = res.error || 'Bot tidak merespons.';
				testFeedback = {
					type: 'error',
					message: res.error || 'Tes koneksi gagal: bot tidak dapat dihubungi.'
				};
			}
		} catch (err: any) {
			channelState.webhookStatus = 'error';
			testFeedback = {
				type: 'error',
				message: err.message || 'Kesalahan jaringan saat menguji koneksi.'
			};
		} finally {
			isTesting = false;
		}
	}

	async function handleDisconnect() {
		if (isDisconnecting) return;
		isDisconnecting = true;
		testFeedback = null;

		try {
			const res = await disconnectTelegram();
			if (res.success) {
				channelState.status = 'disconnected';
				channelState.tokenMasked = '';
				channelState.botUsername = '';
				if (onStatusRefresh) onStatusRefresh();
			} else {
				testFeedback = {
					type: 'error',
					message: res.error || 'Gagal memutuskan bot Telegram.'
				};
			}
		} catch (err: any) {
			testFeedback = {
				type: 'error',
				message: err.message || 'Kesalahan jaringan saat memutuskan bot.'
			};
		} finally {
			isDisconnecting = false;
		}
	}

	function handleTokenSuccess(data: { botId: string; username: string }) {
		channelState.status = 'connected';
		channelState.botId = data.botId;
		channelState.botUsername = `@${data.username}`;
		testFeedback = {
			type: 'success',
			message: `Bot @${data.username} berhasil ditautkan!`
		};
		if (onStatusRefresh) onStatusRefresh();
	}

	function handleOwnerOtpSuccess(chatId?: string) {
		testFeedback = {
			type: 'success',
			message: `Akun Telegram Owner berhasil ditautkan${chatId ? ` (ID: ${chatId})` : ''}! Anda sekarang memiliki akses Asisten.`
		};
		if (onStatusRefresh) onStatusRefresh();
	}
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-5 shadow-xs">
	<!-- Card Title & Status Badge -->
	<div class="flex items-center justify-between">
		<h2 class="text-base sm:text-lg font-inter font-medium text-[#1F2421]">Telegram</h2>
		{#if channelState.status === 'connected'}
			<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-inter font-medium bg-[#EAEFE9] text-[#1D5E37] border border-[#D1E0D3]">
				<span class="w-1.5 h-1.5 rounded-full bg-[#1D5E37]"></span>
				Terhubung
			</span>
		{:else}
			<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-inter font-medium bg-[#FEF2F2] text-[#EF4444] border border-[#FCA5A5]">
				<span class="w-1.5 h-1.5 rounded-full bg-[#EF4444]"></span>
				Terputus
			</span>
		{/if}
	</div>

	<!-- Bot Username -->
	<div class="text-xs sm:text-sm font-inter text-[#4B5563]">
		{#if channelState.botUsername}
			<span class="font-semibold text-[#1F2421]">{channelState.botUsername}</span>
		{:else}
			<span class="text-[#8A918C]">Belum ada bot Telegram yang ditautkan</span>
		{/if}
	</div>

	<!-- Token Bot Status Display (Non-interactive status box, bukan field input) -->
	<div class="space-y-1.5">
		<div class="text-xs sm:text-sm font-inter font-medium text-[#1F2421]">
			Status Token Bot
		</div>
		{#if channelState.status === 'connected'}
			<div
				class="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-[#E5E5DF] rounded-xl flex items-center justify-between gap-2 select-none"
			>
				<div class="flex items-center gap-2 min-w-0">
					<svg class="w-4 h-4 text-[#1D5E37] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
						<path d="M7 11V7a5 5 0 0 1 10 0v4" />
					</svg>
					<span class="text-xs font-mono tracking-wider text-[#374151] truncate">
						{channelState.tokenMasked || '••••••••••••••••'}
					</span>
				</div>
				<span class="text-[11px] font-inter font-medium text-[#1D5E37] whitespace-nowrap shrink-0">
					Terenkripsi
				</span>
			</div>
		{:else}
			<div
				class="w-full px-3.5 py-2.5 bg-[#FAF9F6] border border-dashed border-[#D1D5DB] rounded-xl flex items-center gap-2 text-xs font-inter text-[#6B726D] select-none"
			>
				<svg class="w-4 h-4 text-[#8A918C] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
				</svg>
				<span>Belum ada token tersimpan. Klik <strong>Tautkan bot</strong> di bawah untuk memasukkan token dari @BotFather.</span>
			</div>
		{/if}
	</div>

	<!-- Webhook / Status Info -->
	{#if channelState.status === 'connected'}
		<div class="space-y-0.5 text-xs sm:text-sm font-inter">
			<div class="flex items-center gap-2 text-[#1F2421]">
				<span class="font-medium">Konektivitas</span>
				<span class="text-[#8A918C]">/</span>
				{#if channelState.webhookStatus === 'healthy'}
					<span class="text-[#1D5E37] font-medium">Aktif & Sehat</span>
				{:else if channelState.webhookStatus === 'error'}
					<span class="text-[#EF4444] font-medium">Bermasalah</span>
				{:else}
					<span class="text-[#6B726D] font-medium">Siap Diuji</span>
				{/if}
			</div>
			<div class="text-[11px] sm:text-xs font-inter text-[#6B726D]">
				{channelState.webhookDetail || 'Bot siap menerima pesan pelanggan.'}
			</div>
		</div>
	{/if}

	{#if testFeedback}
		<div
			class="p-3.5 rounded-xl text-xs font-inter leading-relaxed {testFeedback.type === 'success' ? 'bg-[#EAEFE9] border border-[#D1E0D3] text-[#1D5E37]' : 'bg-[#FEF2F2] border border-[#FCA5A5] text-[#EF4444]'}"
		>
			{testFeedback.message}
		</div>
	{/if}

	<!-- Action Buttons -->
	<div class="flex flex-wrap items-center gap-2.5">
		<button
			type="button"
			onclick={() => (isTokenModalOpen = true)}
			class="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-inter font-medium text-[#1F2421] bg-white border border-[#DCDCD5] rounded-xl hover:bg-[#F3F3EE] transition-colors cursor-pointer"
		>
			<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
			</svg>
			<span>{channelState.status === 'connected' ? 'Ganti token' : 'Tautkan bot'}</span>
		</button>
		{#if channelState.status === 'connected'}
			<button
				type="button"
				disabled={isTesting}
				onclick={handleTest}
				class="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-inter font-medium text-[#1F2421] bg-white border border-[#DCDCD5] rounded-xl hover:bg-[#F3F3EE] transition-colors cursor-pointer disabled:opacity-50"
			>
				<svg class="w-3.5 h-3.5 shrink-0 {isTesting ? 'animate-spin' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
				</svg>
				<span>{isTesting ? 'Menguji...' : 'Tes koneksi'}</span>
			</button>
			<button
				type="button"
				disabled={isDisconnecting}
				onclick={handleDisconnect}
				class="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-inter font-medium text-[#EF4444] bg-white border border-[#FCA5A5] rounded-xl hover:bg-[#FEF2F2] transition-colors cursor-pointer disabled:opacity-50"
			>
				<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
					<line x1="12" y1="2" x2="12" y2="12" />
				</svg>
				<span>{isDisconnecting ? 'Memutuskan...' : 'Putuskan bot'}</span>
			</button>
		{/if}
	</div>

	<!-- Owner Telegram Account Status / Binding Footer -->
	<div class="pt-4 border-t border-[#F3F3EE] flex items-center justify-between text-xs font-inter gap-2">
		<div class="flex items-center gap-1.5 flex-wrap">
			<span class="text-[#6B726D]">Akun Telegram Owner:</span>
			<span class="text-[#1F2421] font-medium">Akses Asisten & Owner</span>
		</div>
		<button
			type="button"
			disabled={channelState.status !== 'connected'}
			onclick={() => (isOwnerOtpModalOpen = true)}
			class="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-inter font-medium text-[#1D5E37] hover:text-[#0A4D1F] hover:bg-[#EAEFE9] rounded-lg transition-colors cursor-pointer border border-[#D1E0D3] shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
		>
			<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
				<polyline points="9 12 11 14 15 10" />
			</svg>
			<span>Tautkan via /otp</span>
		</button>
	</div>

	<!-- Security Callout Box -->
	<div class="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E5E5DF] text-xs font-inter text-[#4B5563] leading-relaxed">
		Gunakan token resmi dari @BotFather. Satu token Telegram hanya boleh digunakan oleh satu akun bisnis Meseid.
	</div>
</div>

<TelegramTokenModal
	isOpen={isTokenModalOpen}
	onClose={() => (isTokenModalOpen = false)}
	onSuccess={handleTokenSuccess}
/>

<TelegramOwnerOtpModal
	isOpen={isOwnerOtpModalOpen}
	botUsername={channelState.botUsername}
	onClose={() => (isOwnerOtpModalOpen = false)}
	onSuccess={handleOwnerOtpSuccess}
/>
