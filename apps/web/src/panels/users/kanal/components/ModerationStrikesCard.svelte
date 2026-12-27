<script lang="ts">
	import { onMount } from 'svelte';
	import type {
		ModerationLogItem,
		ModerationStrikeItem,
		ModerationStrikeSummary
	} from '../kanal.types';
	import {
		blockModerationSender,
		fetchBlockedTargetKeys,
		fetchModerationLogs,
		fetchModerationStrikes,
		resetModerationStrike
	} from '../moderation-tracking.service';
	import { filterLogsByQuery, filterStrikesByQuery } from '../moderation-tracking.utils';
	import ModerationLogsFeed from './ModerationLogsFeed.svelte';
	import ModerationStrikesTable from './ModerationStrikesTable.svelte';

	interface Props {
		blockedRefreshTrigger?: number;
		onSenderBlocked?: () => void;
	}

	let { blockedRefreshTrigger = 0, onSenderBlocked }: Props = $props();

	let activeTab = $state<'strikes' | 'logs'>('strikes');
	let channelFilter = $state<'all' | 'whatsapp' | 'telegram'>('all');
	let minWarningsFilter = $state<1 | 3>(1);
	let searchQuery = $state('');
	let selectedSenderId = $state<string | null>(null);
	let selectedChatId = $state<string | null>(null);
	let selectedSenderLabel = $state<string | null>(null);

	let strikes = $state<ModerationStrikeItem[]>([]);
	let summary = $state<ModerationStrikeSummary>({ total_offenders: 0, flagged_three_plus: 0 });
	let logs = $state<ModerationLogItem[]>([]);
	let blockedKeys = $state<Set<string>>(new Set());

	let isLoadingStrikes = $state(true);
	let isLoadingLogs = $state(false);
	let pendingActionId = $state<string | null>(null);
	let confirmAction = $state<{ type: 'block' | 'reset'; item: ModerationStrikeItem } | null>(null);
	let feedback = $state<{ text: string; isError: boolean } | null>(null);

	let visibleStrikes = $derived(filterStrikesByQuery(strikes, searchQuery));
	let visibleLogs = $derived(filterLogsByQuery(logs, searchQuery));

	async function loadStrikesAndBlocked() {
		isLoadingStrikes = true;
		const [strikesRes, blocked] = await Promise.all([
			fetchModerationStrikes({ channel: channelFilter, minWarnings: minWarningsFilter }),
			fetchBlockedTargetKeys()
		]);
		blockedKeys = blocked;
		if (strikesRes.success) {
			strikes = strikesRes.strikes || [];
			summary = strikesRes.summary || { total_offenders: 0, flagged_three_plus: 0 };
		} else {
			feedback = { text: strikesRes.error || 'Gagal memuat daftar pelanggaran.', isError: true };
		}
		isLoadingStrikes = false;
	}

	async function loadLogs() {
		isLoadingLogs = true;
		const logsRes = await fetchModerationLogs({
			channel: channelFilter,
			senderId: selectedSenderId,
			chatId: selectedChatId,
			limit: 50
		});
		if (logsRes.success) {
			logs = logsRes.logs || [];
		} else {
			feedback = { text: logsRes.error || 'Gagal memuat riwayat pelanggaran.', isError: true };
		}
		isLoadingLogs = false;
	}

	async function refreshCurrentView() {
		feedback = null;
		await loadStrikesAndBlocked();
		if (activeTab === 'logs') await loadLogs();
	}

	function handleViewLogs(item: ModerationStrikeItem) {
		selectedSenderId = item.sender_id;
		selectedChatId = item.chat_id || null;
		selectedSenderLabel = item.sender_name || item.sender_id;
		activeTab = 'logs';
		loadLogs();
	}

	function handleClearSenderFilter() {
		selectedSenderId = null;
		selectedChatId = null;
		selectedSenderLabel = null;
		loadLogs();
	}

	async function executeConfirmAction() {
		if (!confirmAction) return;
		const { type, item } = confirmAction;
		confirmAction = null;
		pendingActionId = item.id;
		feedback = null;

		if (type === 'block') {
			const res = await blockModerationSender({
				channel: item.channel,
				senderId: item.sender_id,
				senderName: item.sender_name
			});
			if (res.success) {
				const next = new Set(blockedKeys);
				next.add(`${item.channel}:${item.sender_id}`);
				blockedKeys = next;
				feedback = {
					text: `Kontak ${item.sender_name || item.sender_id} berhasil diblokir secara manual.`,
					isError: false
				};
				onSenderBlocked?.();
			} else {
				feedback = { text: res.error || 'Gagal memblokir kontak.', isError: true };
			}
		} else {
			const res = await resetModerationStrike(item.id);
			if (res.success) {
				feedback = {
					text: `Hitungan peringatan untuk ${item.sender_name || item.sender_id} berhasil direset.`,
					isError: false
				};
				await loadStrikesAndBlocked();
			} else {
				feedback = { text: res.error || 'Gagal mereset hitungan peringatan.', isError: true };
			}
		}
		pendingActionId = null;
	}

	let lastHandledBlockedTrigger = 0;
	$effect(() => {
		const nextTrigger = blockedRefreshTrigger;
		if (nextTrigger > 0 && nextTrigger !== lastHandledBlockedTrigger) {
			lastHandledBlockedTrigger = nextTrigger;
			loadStrikesAndBlocked();
			if (activeTab === 'logs') loadLogs();
		}
	});

	onMount(() => {
		loadStrikesAndBlocked();
	});
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-5 shadow-xs font-inter">
	<!-- Header & KPI Pills -->
	<div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
		<div>
			<div class="flex flex-wrap items-center gap-2">
				<h2 class="text-base sm:text-lg font-medium text-[#1F2421]">
					Pantauan Pelanggaran Grup
				</h2>
				<span class="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-700 border border-gray-200">
					{summary.total_offenders} Total Pelanggar
				</span>
				<span
					class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold border {summary.flagged_three_plus > 0
						? 'bg-rose-50 text-rose-700 border-rose-200'
						: 'bg-emerald-50 text-emerald-700 border-emerald-200'}"
				>
					{summary.flagged_three_plus} Perlu Tinjauan (≥ 3x Peringatan)
				</span>
			</div>
			<p class="text-xs text-[#6B726D] mt-1">
				Pemblokiran tetap diputuskan manual oleh Owner. Gunakan tombol Blokir untuk menghentikan respons bot ke pelanggar.
			</p>
		</div>

		<button
			type="button"
			onclick={refreshCurrentView}
			class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs text-gray-700 hover:bg-gray-50 cursor-pointer transition-colors self-start sm:self-auto"
		>
			<span>Perbarui Data</span>
		</button>
	</div>

	<!-- Sub-Tab & Filter Bar -->
	<div class="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-gray-100 pb-3">
		<div class="inline-flex rounded-lg bg-gray-100 p-1 self-start">
			<button
				type="button"
				onclick={() => {
					activeTab = 'strikes';
					loadStrikesAndBlocked();
				}}
				class="px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors {activeTab === 'strikes'
					? 'bg-white text-gray-900 shadow-2xs'
					: 'text-gray-600 hover:text-gray-900'}"
			>
				Daftar Pelanggar
			</button>
			<button
				type="button"
				onclick={() => {
					activeTab = 'logs';
					loadLogs();
				}}
				class="px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors {activeTab === 'logs'
					? 'bg-white text-gray-900 shadow-2xs'
					: 'text-gray-600 hover:text-gray-900'}"
			>
				Riwayat Pelanggaran
			</button>
		</div>

		<div class="flex flex-wrap items-center gap-2">
			<select
				bind:value={channelFilter}
				onchange={refreshCurrentView}
				class="text-xs px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-gray-700"
			>
				<option value="all">Semua Kanal</option>
				<option value="whatsapp">WhatsApp</option>
				<option value="telegram">Telegram</option>
			</select>

			{#if activeTab === 'strikes'}
				<select
					bind:value={minWarningsFilter}
					onchange={loadStrikesAndBlocked}
					class="text-xs px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-gray-700"
				>
					<option value={1}>Semua Pelanggaran</option>
					<option value={3}>Hanya ≥ 3x Peringatan</option>
				</select>
			{/if}

			<input
				type="text"
				bind:value={searchQuery}
				placeholder="Cari nama, nomor, grup..."
				class="text-xs px-3 py-1.5 rounded-lg border border-gray-200 w-48 focus:outline-none focus:ring-2 focus:ring-rose-500"
			/>
		</div>
	</div>

	{#if confirmAction}
		<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900">
			<span>
				{#if confirmAction.type === 'block'}
					Konfirmasi blokir kontak <strong>{confirmAction.item.sender_name || confirmAction.item.sender_id}</strong>? Bot tidak akan lagi merespons pesannya.
				{:else}
					Konfirmasi reset hitungan pelanggaran untuk <strong>{confirmAction.item.sender_name || confirmAction.item.sender_id}</strong>?
				{/if}
			</span>
			<div class="flex items-center gap-2 shrink-0">
				<button
					type="button"
					onclick={() => (confirmAction = null)}
					class="px-3 py-1 rounded-md bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer"
				>
					Batal
				</button>
				<button
					type="button"
					onclick={executeConfirmAction}
					class="px-3 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
				>
					Ya, Lanjutkan
				</button>
			</div>
		</div>
	{/if}

	{#if feedback}
		<div class="inline-flex items-center gap-1.5 w-full text-xs font-medium px-3 py-2 rounded-lg {feedback.isError ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}">
			{#if feedback.isError}
				<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<circle cx="12" cy="12" r="10" />
					<line x1="15" y1="9" x2="9" y2="15" />
					<line x1="9" y1="9" x2="15" y2="15" />
				</svg>
			{:else}
				<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
					<polyline points="22 4 12 14.01 9 11.01" />
				</svg>
			{/if}
			<span>{feedback.text}</span>
		</div>
	{/if}

	{#if activeTab === 'strikes'}
		<ModerationStrikesTable
			strikes={visibleStrikes}
			{blockedKeys}
			{pendingActionId}
			isLoading={isLoadingStrikes}
			onViewLogs={handleViewLogs}
			onRequestBlock={(item) => (confirmAction = { type: 'block', item })}
			onRequestReset={(item) => (confirmAction = { type: 'reset', item })}
		/>
	{:else}
		<ModerationLogsFeed
			logs={visibleLogs}
			isLoading={isLoadingLogs}
			activeSenderLabel={selectedSenderLabel}
			onClearSenderFilter={handleClearSenderFilter}
		/>
	{/if}
</div>
