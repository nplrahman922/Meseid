<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { goto } from '$app/navigation';
	import { authState, requireAuth } from '../../../auth/authStore';
	import { startRealtimeSync } from '../../../lib/realtime/sse-client';
	import { subscribeDomains } from '../../../lib/realtime/refresh-store';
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
	} from '../copilot/copilot-api.service';
	import type {
		CopilotAvailabilityStatus, CopilotMessageRecord,
		CopilotProposalRecord, CopilotThreadSummary, CopilotUploadAttachment
	} from '../copilot/copilot.types';
	import type { CopilotMascotMood } from '../copilot/components/CopilotMascotAvatar.svelte';
	import CopilotProLockState from '../copilot/components/CopilotProLockState.svelte';
	import {
		createMcpToken,
		fetchMcpAuditProposals,
		fetchMcpTokens,
		revokeMcpToken
	} from './studio-mcp-api.service';
	import type {
		CreateMcpTokenInput,
		McpAuditProposalItem,
		OwnerMcpTokenSummary,
		StudioTabId
	} from './studio.types';
	import StudioSidebar from './components/StudioSidebar.svelte';
	import StudioTopBar from './components/StudioTopBar.svelte';
	import StudioChatPane from './components/StudioChatPane.svelte';
	import StudioMcpConnectPane from './components/StudioMcpConnectPane.svelte';
	import StudioAuditUndoPane from './components/StudioAuditUndoPane.svelte';

	let isAuthorized = $state(false);
	let loadingBoot = $state(true);
	let activeTab = $state<StudioTabId>('chat');
	let mobileSidebarOpen = $state(false);

	let status = $state<CopilotAvailabilityStatus | null>(null);
	let threads = $state<CopilotThreadSummary[]>([]);
	let activeThreadId = $state<string | null>(null);
	let messages = $state<CopilotMessageRecord[]>([]);
	let loadingThreads = $state(false);
	let sending = $state(false);
	let sendingPhase = $state<'thinking' | 'typing'>('thinking');
	let celebrating = $state(false);
	let bannerError = $state<string | null>(null);

	let tokens = $state<OwnerMcpTokenSummary[]>([]);
	let loadingTokens = $state(false);
	let creatingToken = $state(false);
	let revokingTokenId = $state<string | null>(null);
	let tokenError = $state<string | null>(null);
	let newlyCreatedToken = $state<{ name: string; plainToken: string } | null>(null);

	let auditItems = $state<McpAuditProposalItem[]>([]);
	let loadingAudit = $state(false);
	let busyProposalId = $state<string | null>(null);
	let auditFeedback = $state<string | null>(null);

	let stopRealtime: (() => void) | null = null;
	let unsubRealtime: (() => void) | null = null;
	let typingTimer: ReturnType<typeof setTimeout> | undefined;
	let happyTimer: ReturnType<typeof setTimeout> | undefined;

	let businessName = $derived($authState.owner?.businessName || 'Bisnis Anda');
	let effectivePro = $derived(status ? status.isPro : Boolean($authState.owner?.isPro));
	let activeThreadTitle = $derived(threads.find((t) => t.id === activeThreadId)?.title || 'Obrolan Baru');
	let activeTokenCount = $derived(tokens.filter((t) => t.isActive).length);
	let auditBadgeCount = $derived(
		auditItems.filter((i) => i.status === 'pending' || i.status === 'applied').length
	);

	let mascotMood = $derived.by<CopilotMascotMood>(() => {
		if (!effectivePro) return 'sleepy';
		if (sending) return sendingPhase;
		if (celebrating) return 'happy';
		return 'idle';
	});

	function triggerCelebration() {
		celebrating = true;
		if (happyTimer) clearTimeout(happyTimer);
		happyTimer = setTimeout(() => (celebrating = false), 3500);
	}

	function setTab(tab: StudioTabId) {
		activeTab = tab;
		if (typeof window !== 'undefined') {
			const url = new URL(window.location.href);
			url.searchParams.set('tab', tab);
			window.history.replaceState({}, '', url.toString());
		}
	}

	async function loadTokens() {
		loadingTokens = true;
		try {
			tokens = await fetchMcpTokens();
		} catch (e: any) {
			tokenError = e?.message || 'Gagal memuat daftar token MCP.';
		} finally {
			loadingTokens = false;
		}
	}

	async function loadAudit() {
		loadingAudit = true;
		try {
			auditItems = await fetchMcpAuditProposals({ limit: 50 });
		} catch {
			// keep existing items on transient failure
		} finally {
			loadingAudit = false;
		}
	}

	async function selectThread(id: string) {
		bannerError = null;
		activeThreadId = id;
		try {
			messages = (await fetchCopilotThreadDetail(id)).messages;
		} catch (e: any) {
			bannerError = e?.message || 'Gagal memuat isi obrolan.';
		}
	}

	async function handleNewChat() {
		bannerError = null;
		setTab('chat');
		try {
			const created = await createCopilotThread('studio');
			threads = [created, ...threads];
			activeThreadId = created.id;
			messages = [];
		} catch (e: any) {
			bannerError = e?.message || 'Gagal membuat obrolan baru.';
		}
	}

	async function handleDeleteThread(id: string) {
		try {
			await deleteCopilotThread(id);
			threads = threads.filter((t) => t.id !== id);
			if (activeThreadId === id) {
				if (threads.length > 0) await selectThread(threads[0].id);
				else {
					activeThreadId = null;
					messages = [];
				}
			}
		} catch (e: any) {
			bannerError = e?.message || 'Gagal menghapus obrolan.';
		}
	}

	async function handleSendMessage(content: string, attachment?: CopilotUploadAttachment | null) {
		if ((!content.trim() && !attachment) || sending) return;
		bannerError = null;
		sending = true;
		sendingPhase = 'thinking';
		if (typingTimer) clearTimeout(typingTimer);
		typingTimer = setTimeout(() => {
			if (sending) sendingPhase = 'typing';
		}, 1200);

		try {
			let threadId = activeThreadId;
			if (!threadId) {
				const created = await createCopilotThread('studio');
				threads = [created, ...threads];
				threadId = created.id;
				activeThreadId = created.id;
			}

			const tempId = `temp-${Date.now()}`;
			const previewContent = attachment
				? content.trim()
					? `[Lampiran: ${attachment.fileName}]\n${content.trim()}`
					: `[Lampiran: ${attachment.fileName}]`
				: content;
			messages = [
				...messages,
				{
					id: tempId, threadId, role: 'user', content: previewContent,
					toolSteps: [], modelUsed: null, promptTokens: 0, completionTokens: 0,
					createdAt: new Date().toISOString()
				}
			];

			const res = await sendCopilotMessage(threadId, content, 'studio', attachment);
			messages = [
				...messages.filter((m) => m.id !== tempId),
				res.userMessage,
				{ ...res.assistantMessage, proposals: res.proposals }
			];
			if (status) status = { ...status, dailyRemaining: res.dailyRemaining };
			threads = await fetchCopilotThreads();
			await loadAudit();
		} catch (e: any) {
			bannerError = e?.message || 'Gagal mengirim pesan.';
			if (activeThreadId) {
				try {
					messages = (await fetchCopilotThreadDetail(activeThreadId)).messages;
				} catch {
					// ignore
				}
			}
		} finally {
			sending = false;
			if (typingTimer) clearTimeout(typingTimer);
		}
	}

	function patchProposal(updated: CopilotProposalRecord) {
		messages = messages.map((msg) =>
			msg.proposals?.length
				? { ...msg, proposals: msg.proposals.map((p) => (p.id === updated.id ? updated : p)) }
				: msg
		);
	}

	async function runProposalAction(id: string, kind: 'approve' | 'reject' | 'revert') {
		busyProposalId = id;
		auditFeedback = null;
		try {
			if (kind === 'approve') {
				const res = await approveCopilotProposal(id);
				patchProposal(res.proposal);
				auditFeedback = res.detailMessage;
				triggerCelebration();
			} else if (kind === 'reject') {
				patchProposal(await rejectCopilotProposal(id));
			} else {
				const res = await revertCopilotProposal(id);
				patchProposal(res.proposal);
				auditFeedback = res.detailMessage;
			}
			await loadAudit();
		} catch (e: any) {
			bannerError = e?.message || 'Gagal memproses usulan perubahan.';
		} finally {
			busyProposalId = null;
		}
	}

	async function handleCreateToken(input: CreateMcpTokenInput): Promise<boolean> {
		creatingToken = true;
		tokenError = null;
		try {
			const created = await createMcpToken(input);
			tokens = [created.token, ...tokens];
			newlyCreatedToken = { name: created.token.name, plainToken: created.plainToken };
			return true;
		} catch (e: any) {
			tokenError = e?.message || 'Gagal membuat token akses MCP.';
			return false;
		} finally {
			creatingToken = false;
		}
	}

	async function handleRevokeToken(tokenId: string) {
		revokingTokenId = tokenId;
		try {
			await revokeMcpToken(tokenId);
			tokens = tokens.filter((t) => t.id !== tokenId);
		} catch (e: any) {
			tokenError = e?.message || 'Gagal mencabut token.';
		} finally {
			revokingTokenId = null;
		}
	}

	onMount(async () => {
		if (typeof window !== 'undefined') {
			const tabParam = new URLSearchParams(window.location.search).get('tab');
			if (tabParam === 'chat' || tabParam === 'mcp' || tabParam === 'audit') activeTab = tabParam;
		}
		if (!(await requireAuth('owner'))) return;
		isAuthorized = true;

		try {
			status = await fetchCopilotStatus();
			if (status.isPro) {
				loadingThreads = true;
				const [loadedThreads] = await Promise.all([fetchCopilotThreads(), loadTokens(), loadAudit()]);
				threads = loadedThreads;
				if (threads.length > 0) await selectThread(threads[0].id);

				stopRealtime = startRealtimeSync('owner');
				unsubRealtime = subscribeDomains(
					['kb', 'persona', 'jam-operasional', 'kanal', 'beranda'],
					() => void loadAudit()
				);
			}
		} catch (e: any) {
			bannerError = e?.message || 'Gagal memuat Mesi Studio.';
		} finally {
			loadingThreads = false;
			loadingBoot = false;
		}
	});

	onDestroy(() => {
		if (typingTimer) clearTimeout(typingTimer);
		if (happyTimer) clearTimeout(happyTimer);
		stopRealtime?.();
		unsubRealtime?.();
	});
</script>

<svelte:head>
	<title>Mesi Studio - Meseid</title>
</svelte:head>

{#if !isAuthorized || loadingBoot}
	<main data-shell="studio" class="min-h-screen bg-[#F3F3EE] flex items-center justify-center p-6">
		<div class="text-xs font-inter text-[#6B726D]">Menyiapkan ruang kerja Mesi Studio...</div>
	</main>
{:else if !effectivePro}
	<main data-shell="studio" class="min-h-screen bg-[#F3F3EE] flex items-center justify-center p-4 sm:p-8">
		<div class="w-full max-w-md rounded-3xl overflow-hidden border border-[#E5E5DF] bg-white shadow-sm">
			<CopilotProLockState onUpgrade={() => goto('/dashboard?tab=langganan')} onClose={() => goto('/dashboard')} />
		</div>
	</main>
{:else}
	<div data-shell="studio" class="h-screen bg-[#F3F3EE] p-0 sm:p-2.5 lg:p-4 flex overflow-hidden">
		<div class="flex-1 min-w-0 flex bg-white sm:rounded-2xl sm:border sm:border-[#E5E5DF] shadow-[0_2px_12px_rgba(31,36,33,0.04)] overflow-hidden">
			<div class="hidden md:flex h-full">
				<StudioSidebar
					{businessName} {activeTab} {mascotMood} {threads} {activeThreadId} {loadingThreads}
					{activeTokenCount} {auditBadgeCount}
					dailyRemaining={status?.dailyRemaining ?? 0} dailyLimit={status?.dailyLimit ?? 200}
					onSelectTab={setTab} onNewChat={handleNewChat} onSelectThread={selectThread} onDeleteThread={handleDeleteThread}
				/>
			</div>

			{#if mobileSidebarOpen}
				<div class="fixed inset-0 z-50 md:hidden flex" role="dialog" aria-modal="true">
					<button type="button" class="fixed inset-0 bg-[#1F2421]/45" onclick={() => (mobileSidebarOpen = false)} aria-label="Tutup menu studio"></button>
					<div class="relative z-10 h-full shadow-2xl">
						<StudioSidebar
							{businessName} {activeTab} {mascotMood} {threads} {activeThreadId} {loadingThreads}
							{activeTokenCount} {auditBadgeCount}
							dailyRemaining={status?.dailyRemaining ?? 0} dailyLimit={status?.dailyLimit ?? 200}
							onSelectTab={setTab} onNewChat={handleNewChat} onSelectThread={selectThread} onDeleteThread={handleDeleteThread}
							onCloseMobile={() => (mobileSidebarOpen = false)}
						/>
					</div>
				</div>
			{/if}

			<main class="flex-1 min-w-0 flex flex-col bg-white">
				<StudioTopBar {activeTab} onSelectTab={setTab} onOpenMobileMenu={() => (mobileSidebarOpen = true)} />

				{#if activeTab === 'chat'}
					<StudioChatPane
						threadTitle={activeThreadTitle} {businessName} {messages} {sending} {mascotMood}
						{busyProposalId} {bannerError} onDismissError={() => (bannerError = null)}
						onSend={handleSendMessage}
						onApproveProposal={(id) => runProposalAction(id, 'approve')}
						onRejectProposal={(id) => runProposalAction(id, 'reject')}
						onRevertProposal={(id) => runProposalAction(id, 'revert')}
					/>
				{:else if activeTab === 'mcp'}
					<StudioMcpConnectPane
						{businessName} {tokens} {loadingTokens} {creatingToken} {revokingTokenId}
						{newlyCreatedToken} errorMessage={tokenError}
						onCreateToken={handleCreateToken} onRevokeToken={handleRevokeToken}
						onDismissNewToken={() => (newlyCreatedToken = null)}
					/>
				{:else}
					<StudioAuditUndoPane
						items={auditItems} loading={loadingAudit} {busyProposalId} feedbackBanner={auditFeedback}
						onRefresh={loadAudit}
						onApprove={(id) => runProposalAction(id, 'approve')}
						onReject={(id) => runProposalAction(id, 'reject')}
						onRevert={(id) => runProposalAction(id, 'revert')}
					/>
				{/if}
			</main>
		</div>
	</div>
{/if}
