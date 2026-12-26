<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import KanalHeader from './components/KanalHeader.svelte';
	import WhatsAppCard from './components/WhatsAppCard.svelte';
	import TelegramCard from './components/TelegramCard.svelte';
	import GoogleIntegrationCard from './components/GoogleIntegrationCard.svelte';
	import AllowedContactsCard from './components/AllowedContactsCard.svelte';
	import BannedWordsCard from './components/BannedWordsCard.svelte';
	import ModerationStrikesCard from './components/ModerationStrikesCard.svelte';
	import ConnectionLogsCard from './components/ConnectionLogsCard.svelte';
	import { fetchKanalStatus } from './kanal-bot.service';
	import {
		fetchGoogleStatus,
		disconnectGoogleCalendar,
		getTzShortLabel,
	} from '../jadwal/jadwal-api.service';
	import { fetchWorkspaceStatus } from '../dokumen/dokumen-api.service';
	import { bumpDomains, subscribeDomains } from '../../../lib/realtime/refresh-store';
	import type {
		WhatsAppChannelState,
		TelegramChannelState,
		GoogleIntegrationState,
		ConnectionLogItem,
	} from './kanal.types';

	interface Props {
		businessName?: string;
		userName?: string;
		role?: string;
		dateText?: string;
	}

	let {
		businessName = 'Bisnis Saya',
		userName = 'Owner',
		role = 'Owner',
		dateText = ''
	}: Props = $props();

	let accessRulesRefreshKey = $state(0);
	let moderationBlockedRefreshKey = $state(0);

	let waState = $state<WhatsAppChannelState>({
		status: 'disconnected',
		businessName,
		phoneNumber: null,
		phoneNumberMasked: '',
		qrCaption: 'Buka WhatsApp di HP Anda untuk memindai kode QR.',
		qrDataUrl: undefined,
		conflictReason: null,
		ownerPhone: null,
		ownerPhoneVerified: false
	});

	let tgState = $state<TelegramChannelState>({
		status: 'disconnected',
		botId: null,
		botUsername: '',
		tokenMasked: '',
		webhookStatus: 'untested',
		webhookDetail: 'Belum diuji'
	});

	let googleState = $state<GoogleIntegrationState>({
		status: 'disconnected',
		accountEmail: '',
		accountType: 'Akun Google Workspace / Gmail',
		calendarId: 'primary',
		timezone: 'Asia/Jakarta',
		lastSyncedAt: '-',
		calendarEnabled: false,
		driveEnabled: false
	});

	let pollTimer: ReturnType<typeof setInterval> | null = null;
	let lastCheckedAt = $state('');

	async function loadStatus() {
		try {
			const prevWaStatus = waState.status;
			const prevTgStatus = tgState.status;
			const [res, gStatus, wsStatus] = await Promise.all([
				fetchKanalStatus(),
				fetchGoogleStatus().catch(() => null),
				fetchWorkspaceStatus().catch(() => null),
			]);
			if (res.success && res.data) {
				const d = res.data;
				waState.status = d.whatsapp.status;
				waState.phoneNumber = d.whatsapp.phoneNumber;
				waState.qrDataUrl = d.whatsapp.qr || undefined;
				waState.conflictReason = d.whatsapp.conflictReason;
				waState.businessName = d.businessName || businessName;
				waState.ownerPhone = d.ownerPhone;
				waState.ownerPhoneVerified = d.ownerPhoneVerified;

				tgState.status = d.telegram.status;
				tgState.botId = d.telegram.botId;
				tgState.botUsername = d.telegram.botUsername || (d.telegram.status === 'connected' ? 'Bot Telegram Terdaftar' : '');
				tgState.tokenMasked = d.telegram.tokenMasked || '';

				if (
					(prevWaStatus !== 'connected' && d.whatsapp.status === 'connected') ||
					(prevTgStatus !== 'connected' && d.telegram.status === 'connected')
				) {
					accessRulesRefreshKey += 1;
					moderationBlockedRefreshKey += 1;
					bumpDomains(['kanal', 'beranda'], { immediate: true });
				}
			}
			lastCheckedAt = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
			if (gStatus) {
				const tz = gStatus.timezone || 'Asia/Jakarta';
				const tzAbbr = getTzShortLabel(tz);
				googleState = {
					status: gStatus.connected ? 'connected' : 'disconnected',
					accountEmail: gStatus.accountEmail || '',
					accountType: 'Akun Google',
					calendarId: gStatus.calendarId || 'primary',
					timezone: tz,
					lastSyncedAt: gStatus.lastSyncedAt
						? `${new Date(gStatus.lastSyncedAt).toLocaleTimeString('id-ID', { timeZone: tz, hour: '2-digit', minute: '2-digit' })} ${tzAbbr}`
						: '-',
					calendarEnabled: Boolean(gStatus.connected && gStatus.hasCalendarScope),
					driveEnabled: Boolean(wsStatus?.hasDriveScope ?? (gStatus.connected && gStatus.scopes.some((s) => s.includes('drive')))),
					driveBindingStatus: wsStatus?.binding?.binding_status || 'uninitialized',
					driveRootFolderId: wsStatus?.binding?.drive_root_folder_id || null,
					sheet01Id: wsStatus?.binding?.sheet_01_id || null,
					sheet02Id: wsStatus?.binding?.sheet_02_id || null,
					sheet03Id: wsStatus?.binding?.sheet_03_id || null,
					sheet04Id: wsStatus?.binding?.sheet_04_id || null,
					exportFolderId: wsStatus?.binding?.export_folder_id || null,
					workspaceLastSyncedAt: wsStatus?.binding?.last_synced_at || null,
					workspaceError: wsStatus?.binding?.last_error || null,
				};
			}
		} catch (err) {
			console.error('Failed to load kanal status:', err);
		}
	}

	function handleConnectGoogle() {
		window.location.href = '/api/auth/google?features=calendar,drive&returnUrl=/dashboard?tab=kanal';
	}

	async function handleRevokeGoogle() {
		try {
			await disconnectGoogleCalendar();
			await loadStatus();
		} catch (err) {
			console.error('Gagal mencabut akses Google:', err);
		}
	}

	function startPollingIfNeeded() {
		stopPolling();
		pollTimer = setInterval(async () => {
			if (waState.status === 'connecting' || waState.status === 'qr_ready') {
				await loadStatus();
			}
		}, 2500);
	}

	function stopPolling() {
		if (pollTimer) {
			clearInterval(pollTimer);
			pollTimer = null;
		}
	}

	$effect(() => {
		if (waState.status === 'connecting' || waState.status === 'qr_ready') {
			startPollingIfNeeded();
		} else {
			stopPolling();
		}
	});

	onMount(() => {
		loadStatus();
		return subscribeDomains(['kanal'], async () => {
			await loadStatus();
			accessRulesRefreshKey += 1;
			moderationBlockedRefreshKey += 1;
		});
	});

	onDestroy(() => {
		stopPolling();
	});

	let connectionLogs = $derived<ConnectionLogItem[]>([
		{
			id: 'live-status',
			timestamp: lastCheckedAt || 'Baru saja',
			title: 'Status kanal diperbarui',
			description: `WhatsApp: ${waState.status === 'connected' ? `Terhubung (${waState.phoneNumber || 'aktif'})` : waState.status} · Telegram: ${tgState.status === 'connected' ? tgState.botUsername || 'Terhubung' : 'Belum terhubung'}`
		},
		{
			id: 'google-status',
			timestamp: googleState.lastSyncedAt !== '-' ? googleState.lastSyncedAt : (lastCheckedAt || 'Baru saja'),
			title: googleState.status === 'connected' ? 'Integrasi Google aktif' : 'Integrasi Google belum terhubung',
			description: googleState.status === 'connected'
				? `Akun ${googleState.accountEmail || 'Google'} · Calendar: ${googleState.calendarEnabled ? 'Aktif' : 'Nonaktif'} · Drive: ${googleState.driveEnabled ? 'Aktif' : 'Nonaktif'}`
				: 'Hubungkan Google untuk mengaktifkan Calendar & Drive pembukuan.'
		}
	]);

	let connectionSummary = $derived.by(() => {
		const parts: string[] = [];
		if (waState.status === 'connected') parts.push('WhatsApp tersambung');
		else parts.push('WhatsApp terputus');

		if (tgState.status === 'connected') parts.push('Telegram tersambung');
		else parts.push('Telegram belum terhubung');

		return `${parts.join(' · ')}. Diperiksa secara real-time.`;
	});
</script>

<div class="w-full max-w-5xl mx-auto space-y-6 pb-12">
	<!-- Top Header with Status Banner -->
	<KanalHeader
		businessName={waState.businessName || businessName}
		{role}
		{dateText}
		{connectionSummary}
	/>

	<!-- Two-column Grid for Messaging Channels -->
	<div class="grid grid-cols-1 md:grid-cols-2 gap-6">
		<WhatsAppCard
			bind:channelState={waState}
			onStatusRefresh={loadStatus}
		/>
		<TelegramCard
			bind:channelState={tgState}
			onStatusRefresh={loadStatus}
		/>
	</div>

	<!-- Full-width Google Integration Card -->
	<GoogleIntegrationCard
		bind:integrationState={googleState}
		businessName={waState.businessName || businessName}
		onConnect={handleConnectGoogle}
		onConnectDrive={handleConnectGoogle}
		onManagePermissions={handleConnectGoogle}
		onRevokeAccess={handleRevokeGoogle}
	/>

	<!-- Full-width Whitelist & Access Rights Card -->
	<AllowedContactsCard
		refreshTrigger={accessRulesRefreshKey}
		onRuleStatusChanged={() => (moderationBlockedRefreshKey += 1)}
	/>

	<!-- Full-width Moderation & Banned Words Card -->
	<BannedWordsCard />

	<!-- Full-width Moderation Strikes & Violation Logs Card -->
	<ModerationStrikesCard
		blockedRefreshTrigger={moderationBlockedRefreshKey}
		onSenderBlocked={() => (accessRulesRefreshKey += 1)}
	/>

	<!-- Full-width Connection Audit Logs Card -->
	<ConnectionLogsCard logs={connectionLogs} />
</div>
