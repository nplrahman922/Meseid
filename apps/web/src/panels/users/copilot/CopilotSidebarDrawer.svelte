<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { copilotDrawerOpen, closeCopilotDrawer, toggleCopilotDrawer } from './copilot.store';
	import type {
		CopilotAvailabilityStatus, CopilotMessageRecord,
		CopilotProposalRecord, CopilotThreadSummary, CopilotUploadAttachment
	} from './copilot.types';
	import {
		approveCopilotProposal,
		createCopilotThread,
		deleteCopilotThread,
		fetchCopilotStatus,
		fetchCopilotThreadDetail,
		fetchCopilotThreads,
		rejectCopilotProposal,
		revertCopilotProposal,
		sendCopilotMessage
	} from './copilot-api.service';
	import CopilotHeader from './components/CopilotHeader.svelte';
	import CopilotMascotAvatar, { type CopilotMascotMood } from './components/CopilotMascotAvatar.svelte';
	import CopilotFloatingLauncher from './components/CopilotFloatingLauncher.svelte';
	import CopilotProLockState from './components/CopilotProLockState.svelte';
	import CopilotThreadList from './components/CopilotThreadList.svelte';
	import CopilotMessageList from './components/CopilotMessageList.svelte';
	import CopilotQuickPrompts from './components/CopilotQuickPrompts.svelte';
	import CopilotComposer from './components/CopilotComposer.svelte';

	interface Props {
		activeTab: string;
		businessName: string;
		isPro: boolean;
		onUpgradePro: () => void;
	}

	let { activeTab, businessName, isPro, onUpgradePro }: Props = $props();

	let status = $state<CopilotAvailabilityStatus | null>(null);
	let threads = $state<CopilotThreadSummary[]>([]);
	let activeThreadId = $state<string | null>(null);
	let messages = $state<CopilotMessageRecord[]>([]);
	let viewMode = $state<'chat' | 'history'>('chat');
	let loadingThreads = $state(false);
	let sending = $state(false);
	let sendingPhase = $state<'thinking' | 'typing'>('thinking');
	let celebrating = $state(false);
	let idleSleepy = $state(false);
	let busyProposalId = $state<string | null>(null);
	let bannerError = $state<string | null>(null);
	let initializedForPro = $state(false);

	let typingTimer: ReturnType<typeof setTimeout> | undefined;
	let happyTimer: ReturnType<typeof setTimeout> | undefined;
	let sleepyTimer: ReturnType<typeof setTimeout> | undefined;

	let effectivePro = $derived(status ? status.isPro : isPro);
	let isMaintenanceOrUnconfigured = $derived(
		status?.lockReason === 'DISABLED_BY_ADMIN' || status?.lockReason === 'MODEL_NOT_CONFIGURED'
	);

	let mascotMood = $derived.by<CopilotMascotMood>(() => {
		if (!effectivePro || isMaintenanceOrUnconfigured) return 'sleepy';
		if (sending) return sendingPhase;
		if (celebrating) return 'happy';
		if (idleSleepy) return 'sleepy';
		return 'idle';
	});

	const tabDisplayNames: Record<string, string> = {
		beranda: 'Beranda',
		kanal: 'Kanal Bot',
		'knowledge-base': 'Knowledge Base',
		'persona-bot': 'Persona Bot',
		'jam-operasional': 'Jam Operasional',
		jadwal: 'Jadwal',
		keuangan: 'Keuangan',
		dokumen: 'Dokumen',
		langganan: 'Langganan',
		pengaturan: 'Pengaturan'
	};

	function resetIdleSleepyTimer() {
		idleSleepy = false;
		if (sleepyTimer) clearTimeout(sleepyTimer);
		sleepyTimer = setTimeout(() => {
			if (!sending && !celebrating) idleSleepy = true;
		}, 120_000);
	}

	function triggerCelebration() {
		celebrating = true;
		if (happyTimer) clearTimeout(happyTimer);
		happyTimer = setTimeout(() => {
			celebrating = false;
		}, 4000);
	}

	async function loadInitial() {
		bannerError = null;
		try {
			status = await fetchCopilotStatus();
			if (status.isPro && !status.locked) {
				loadingThreads = true;
				threads = await fetchCopilotThreads();
				if (threads.length > 0 && !activeThreadId) {
					await selectThread(threads[0].id);
				}
				initializedForPro = true;
			}
		} catch (err: any) {
			bannerError = err?.message || 'Gagal memuat Asisten Copilot.';
		} finally {
			loadingThreads = false;
		}
	}

	async function selectThread(id: string) {
		bannerError = null;
		resetIdleSleepyTimer();
		try {
			const detail = await fetchCopilotThreadDetail(id);
			activeThreadId = detail.thread.id;
			messages = detail.messages;
			viewMode = 'chat';
		} catch (err: any) {
			bannerError = err?.message || 'Gagal memuat percakapan.';
		}
	}

	async function handleNewChat() {
		bannerError = null;
		resetIdleSleepyTimer();
		try {
			const created = await createCopilotThread(activeTab);
			threads = [created, ...threads];
			activeThreadId = created.id;
			messages = [];
			viewMode = 'chat';
		} catch (err: any) {
			bannerError = err?.message || 'Gagal membuat obrolan baru.';
		}
	}

	async function handleDeleteThread(id: string) {
		bannerError = null;
		try {
			await deleteCopilotThread(id);
			threads = threads.filter((t) => t.id !== id);
			if (activeThreadId === id) {
				activeThreadId = null;
				messages = [];
			}
		} catch (err: any) {
			bannerError = err?.message || 'Gagal menghapus obrolan.';
		}
	}

	async function handleSearchThreads(q: string) {
		try {
			threads = await fetchCopilotThreads(q);
		} catch {
			// ignore transient search error
		}
	}

	async function handleSend(content: string, attachment?: CopilotUploadAttachment | null) {
		if (!effectivePro || sending) return;
		bannerError = null;
		resetIdleSleepyTimer();
		sending = true;
		sendingPhase = 'thinking';
		if (typingTimer) clearTimeout(typingTimer);
		typingTimer = setTimeout(() => {
			if (sending) sendingPhase = 'typing';
		}, 2200);
		try {
			let threadId = activeThreadId;
			if (!threadId) {
				const created = await createCopilotThread(activeTab);
				threadId = created.id;
				activeThreadId = created.id;
				threads = [created, ...threads];
			}
			const res = await sendCopilotMessage(threadId, content, activeTab, attachment);
			messages = [...messages, res.userMessage, res.assistantMessage];
			if (status) {
				status = {
					...status,
					dailyRemaining: res.dailyRemaining,
					dailyUsed: Math.max(0, status.dailyLimit - res.dailyRemaining)
				};
			}
			threads = await fetchCopilotThreads();
		} catch (err: any) {
			bannerError = err?.message || 'Gagal memproses perintah AI.';
		} finally {
			if (typingTimer) clearTimeout(typingTimer);
			sending = false;
			resetIdleSleepyTimer();
		}
	}

	function patchProposalInMessages(updated: CopilotProposalRecord) {
		messages = messages.map((m) => ({
			...m,
			proposals: (m.proposals || []).map((p) => (p.id === updated.id ? updated : p))
		}));
	}

	async function handleApproveProposal(id: string) {
		busyProposalId = id;
		bannerError = null;
		resetIdleSleepyTimer();
		try {
			const res = await approveCopilotProposal(id);
			patchProposalInMessages(res.proposal);
			triggerCelebration();
		} catch (err: any) {
			bannerError = err?.message || 'Gagal menerapkan perubahan.';
		} finally {
			busyProposalId = null;
		}
	}

	async function handleRejectProposal(id: string) {
		busyProposalId = id;
		bannerError = null;
		resetIdleSleepyTimer();
		try {
			const updated = await rejectCopilotProposal(id);
			patchProposalInMessages(updated);
		} catch (err: any) {
			bannerError = err?.message || 'Gagal membatalkan usulan.';
		} finally {
			busyProposalId = null;
		}
	}

	async function handleRevertProposal(id: string) {
		busyProposalId = id;
		bannerError = null;
		resetIdleSleepyTimer();
		try {
			const res = await revertCopilotProposal(id);
			patchProposalInMessages(res.proposal);
		} catch (err: any) {
			bannerError = err?.message || 'Gagal mengurungkan perubahan.';
		} finally {
			busyProposalId = null;
		}
	}

	function handleGlobalShortcut(e: KeyboardEvent) {
		if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
			e.preventDefault();
			toggleCopilotDrawer();
		}
	}

	$effect(() => {
		if ($copilotDrawerOpen) {
			resetIdleSleepyTimer();
			if (!status || (isPro && !initializedForPro)) {
				loadInitial();
			}
		}
	});

	onMount(() => {
		if (typeof window !== 'undefined') {
			window.addEventListener('keydown', handleGlobalShortcut);
		}
	});

	onDestroy(() => {
		if (typingTimer) clearTimeout(typingTimer);
		if (happyTimer) clearTimeout(happyTimer);
		if (sleepyTimer) clearTimeout(sleepyTimer);
		if (typeof window !== 'undefined') {
			window.removeEventListener('keydown', handleGlobalShortcut);
		}
	});
</script>

{#if !$copilotDrawerOpen}
	<CopilotFloatingLauncher isPro={effectivePro} onOpen={toggleCopilotDrawer} />
{:else}
	<!-- Backdrop for Mobile & Tablet Overlay -->
	<button
		type="button"
		aria-label="Tutup latar sidebar asisten"
		onclick={closeCopilotDrawer}
		class="fixed inset-0 bg-black/30 z-40 xl:hidden cursor-pointer"
	></button>

	<aside
		class="fixed xl:sticky top-0 right-0 z-50 xl:z-20 h-screen max-h-screen overflow-hidden w-full sm:w-[420px] xl:w-[410px] shrink-0 bg-white border-l border-[#D1D5DB] shadow-xl xl:shadow-sm flex flex-col"
	>
		<CopilotHeader
			{businessName}
			modelLabel={status?.modelLabel ?? null}
			{viewMode}
			isPro={effectivePro}
			{mascotMood}
			onToggleHistory={() => (viewMode = viewMode === 'history' ? 'chat' : 'history')}
			onNewChat={handleNewChat}
			onClose={closeCopilotDrawer}
		/>

		{#if !effectivePro}
			<CopilotProLockState
				onUpgrade={() => {
					closeCopilotDrawer();
					onUpgradePro();
				}}
				onClose={closeCopilotDrawer}
			/>
		{:else if isMaintenanceOrUnconfigured}
			<div class="flex-1 min-h-0 p-5 flex items-center justify-center bg-[#EEF5F0]">
				<div class="bg-white border border-[#E5E5DF] rounded-2xl p-6 text-center space-y-3 shadow-2xs">
					<div class="flex justify-center">
						<CopilotMascotAvatar mood="sleepy" size="lg" />
					</div>
					<div class="text-sm font-inter font-bold text-[#1F2421]">
						{status?.lockReason === 'DISABLED_BY_ADMIN'
							? 'Mesi Sedang Istirahat (Maintenance)'
							: 'Model AI Belum Dikonfigurasi'}
					</div>
					<p class="text-xs font-inter text-[#4B5563] leading-relaxed">
						{status?.lockReason === 'DISABLED_BY_ADMIN'
							? 'Administrator sementara menonaktifkan Asisten Copilot AI. Silakan coba beberapa saat lagi.'
							: 'Administrator perlu memilih provider & model AI untuk Copilot di Panel Admin.'}
					</p>
				</div>
			</div>
		{:else}
			<div class="px-4 py-2 bg-[#EEF5F0]/70 border-b border-[#D1E0D3] flex items-center justify-between text-[11px] font-inter text-[#374151] shrink-0">
				<span class="font-semibold text-[#1D5E37]">
					Konteks: {tabDisplayNames[activeTab] || activeTab}
				</span>
				{#if status}
					<span class="font-medium text-[#1D5E37]">
						Kuota Pro: {status.dailyRemaining} / {status.dailyLimit}
					</span>
				{/if}
			</div>

			{#if bannerError}
				<div class="px-4 py-2 bg-red-50 border-b border-red-200 text-[11px] font-inter text-red-700 flex items-center justify-between gap-2 shrink-0">
					<span>{bannerError}</span>
					<button type="button" onclick={() => (bannerError = null)} aria-label="Tutup pesan error" class="cursor-pointer shrink-0">
						<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
					</button>
				</div>
			{/if}

			{#if viewMode === 'history'}
				<CopilotThreadList
					{threads}
					{activeThreadId}
					loading={loadingThreads}
					onSelectThread={selectThread}
					onNewChat={handleNewChat}
					onDeleteThread={handleDeleteThread}
					onSearch={handleSearchThreads}
				/>
			{:else}
				<CopilotMessageList
					{businessName}
					{messages}
					{sending}
					loadingMood={sendingPhase}
					{busyProposalId}
					onSelectPrompt={handleSend}
					onApproveProposal={handleApproveProposal}
					onRejectProposal={handleRejectProposal}
					onRevertProposal={handleRevertProposal}
				/>
				<CopilotQuickPrompts
					{activeTab}
					disabled={sending}
					visible={messages.length > 0}
					onSelectPrompt={handleSend}
				/>
				<CopilotComposer disabled={sending} onSend={handleSend} />
			{/if}
		{/if}
	</aside>
{/if}
