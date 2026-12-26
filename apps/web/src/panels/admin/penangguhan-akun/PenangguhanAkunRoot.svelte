<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { subscribeDomains } from '../../../lib/realtime/refresh-store';
	import SuspendOwnerFormCard from './components/SuspendOwnerFormCard.svelte';
	import SuspendedOwnersListCard from './components/SuspendedOwnersListCard.svelte';
	import AdminAuditLogTableCard from './components/AdminAuditLogTableCard.svelte';
	import {
		fetchAdminAuditLogs,
		fetchOwnersByStatus,
		suspendOwnerAccount,
		unsuspendOwnerAccount
	} from './penangguhan-akun-api.service';
	import type {
		AdminAuditLogsResponse,
		GovernanceOwnerRow
	} from './penangguhan-akun.types';

	interface Props {
		refreshSignal?: number;
	}

	let { refreshSignal = 0 }: Props = $props();

	let activeOwners = $state<GovernanceOwnerRow[]>([]);
	let suspendedOwners = $state<GovernanceOwnerRow[]>([]);
	let auditData = $state<AdminAuditLogsResponse | null>(null);

	let loadingOwners = $state(false);
	let loadingAudit = $state(false);

	let auditActionFilter = $state('all');
	let auditSearch = $state('');
	let auditPage = $state(1);

	let toastMessage = $state<string | null>(null);
	let errorMessage = $state<string | null>(null);

	function showToast(msg: string) {
		errorMessage = null;
		toastMessage = msg;
		setTimeout(() => {
			if (toastMessage === msg) toastMessage = null;
		}, 5000);
	}

	function showError(err: unknown) {
		errorMessage = err instanceof Error ? err.message : 'Terjadi kesalahan tata kelola akun.';
	}

	async function loadOwners() {
		loadingOwners = true;
		try {
			const [activeRes, suspendedRes] = await Promise.all([
				fetchOwnersByStatus('active', 100),
				fetchOwnersByStatus('suspended', 100)
			]);
			activeOwners = activeRes.items || [];
			suspendedOwners = suspendedRes.items || [];
		} catch (e) {
			showError(e);
		} finally {
			loadingOwners = false;
		}
	}

	async function loadAuditLogs() {
		loadingAudit = true;
		try {
			auditData = await fetchAdminAuditLogs({
				action: auditActionFilter,
				search: auditSearch,
				page: auditPage,
				limit: 25
			});
		} catch (e) {
			showError(e);
		} finally {
			loadingAudit = false;
		}
	}

	async function loadAll(options?: { silent?: boolean }) {
		if (options?.silent) {
			await Promise.all([
				Promise.all([fetchOwnersByStatus('active', 100), fetchOwnersByStatus('suspended', 100)])
					.then(([a, s]) => {
						activeOwners = a.items || [];
						suspendedOwners = s.items || [];
					})
					.catch(() => {}),
				fetchAdminAuditLogs({ action: auditActionFilter, search: auditSearch, page: auditPage, limit: 25 })
					.then((r) => (auditData = r))
					.catch(() => {})
			]);
			return;
		}
		await Promise.all([loadOwners(), loadAuditLogs()]);
	}

	onMount(() => {
		loadAll();
		return subscribeDomains(['admin-governance', 'admin-owners'], () => loadAll({ silent: true }));
	});

	let lastRefresh = untrack(() => refreshSignal);
	$effect(() => {
		const sig = refreshSignal;
		if (sig > 0 && sig !== lastRefresh) {
			lastRefresh = sig;
			untrack(() => {
				loadAll();
			});
		}
	});

	async function handleSuspend(ownerId: string, reason: string) {
		try {
			const msg = await suspendOwnerAccount(ownerId, reason);
			showToast(msg);
			auditPage = 1;
			await loadAll();
		} catch (e) {
			showError(e);
		}
	}

	async function handleUnsuspend(ownerId: string, reason: string) {
		try {
			const msg = await unsuspendOwnerAccount(ownerId, reason);
			showToast(msg);
			auditPage = 1;
			await loadAll();
		} catch (e) {
			showError(e);
		}
	}
</script>

<div class="w-full max-w-6xl mx-auto space-y-6 pb-10">
	<header class="w-full space-y-4">
		<div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
			<div class="space-y-1.5">
				<div class="flex flex-wrap items-center gap-2">
					<h1 class="text-2xl sm:text-3xl font-intel font-normal text-[#111111] tracking-wide">
						Penangguhan Akun &amp; Audit Trail
					</h1>
					<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-inter font-medium rounded-full bg-[#E8F9E6] text-[#0E6B2B] border border-[#1ED10E]/30">
						<span class="w-1.5 h-1.5 rounded-full bg-[#1ED10E]"></span>
						<span>Security Governance</span>
					</span>
				</div>
				<p class="text-sm font-inter text-[#4B5563]">
					Kontrol pembekuan &amp; pemulihan akses tenant serta pencatatan permanen seluruh aksi Administrator.
				</p>
			</div>

			<button
				type="button"
				disabled={loadingOwners || loadingAudit}
				onclick={() => loadAll()}
				title="Muat ulang data"
				aria-label="Muat ulang data"
				class="self-start lg:self-auto p-2 text-[#4B5563] bg-white border border-[#E5E7EB] rounded-xl hover:bg-[#F9FAFB] hover:text-[#111111] cursor-pointer disabled:opacity-50 shrink-0"
			>
				<svg class="w-4 h-4 {loadingOwners || loadingAudit ? 'animate-spin text-[#0E6B2B]' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36" /><polyline points="21 3 21 9 15 9" /></svg>
			</button>
		</div>

		<div class="w-full flex items-center py-0.5">
			<div class="relative w-full flex items-center">
				<div class="w-2.5 h-2.5 rounded-full border-2 border-[#1ED10E] bg-white shrink-0"></div>
				<div class="flex-1 h-[1.5px] bg-[#1ED10E]/60"></div>
				<div class="w-2.5 h-2.5 rounded-full border-2 border-[#1ED10E] bg-white shrink-0"></div>
			</div>
		</div>
	</header>

	{#if toastMessage}
		<div class="px-4 py-3 rounded-xl border border-[#C6F0C2] bg-[#E8F9E6] text-[#0E6B2B] text-xs font-inter font-medium flex items-center justify-between gap-2">
			<span>{toastMessage}</span>
			<button type="button" onclick={() => (toastMessage = null)} title="Tutup" aria-label="Tutup notifikasi" class="p-1 rounded-lg hover:bg-black/5 cursor-pointer shrink-0">
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
			</button>
		</div>
	{/if}

	{#if errorMessage}
		<div class="px-4 py-3 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-inter font-medium flex items-center justify-between gap-2">
			<span>{errorMessage}</span>
			<button type="button" onclick={() => (errorMessage = null)} title="Tutup" aria-label="Tutup notifikasi error" class="p-1 rounded-lg hover:bg-black/5 cursor-pointer shrink-0">
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
			</button>
		</div>
	{/if}

	<!-- KPI Strip -->
	<div class="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 font-inter">
		<div class="bg-white rounded-2xl border border-[#E5E7EB] p-4 shadow-2xs">
			<p class="text-[11px] font-medium text-[#6B7280] uppercase tracking-wider">Tenant Aktif</p>
			<p class="text-2xl font-intel font-semibold text-[#0E6B2B] mt-1">{activeOwners.length}</p>
			<p class="text-[11px] text-[#6B7280] mt-0.5">Beroperasi normal &amp; dapat menerima pesan bot</p>
		</div>
		<div class="bg-white rounded-2xl border border-[#E5E7EB] p-4 shadow-2xs">
			<p class="text-[11px] font-medium text-[#6B7280] uppercase tracking-wider">Tenant Ditangguhkan</p>
			<p class="text-2xl font-intel font-semibold mt-1 {suspendedOwners.length > 0 ? 'text-red-600' : 'text-[#111111]'}">
				{suspendedOwners.length}
			</p>
			<p class="text-[11px] text-[#6B7280] mt-0.5">Akses login &amp; layanan bot dibekukan sementara</p>
		</div>
		<div class="bg-white rounded-2xl border border-[#E5E7EB] p-4 shadow-2xs">
			<p class="text-[11px] font-medium text-[#6B7280] uppercase tracking-wider">Total Entri Audit Trail</p>
			<p class="text-2xl font-intel font-semibold text-[#111111] mt-1">{auditData?.pagination.total ?? 0}</p>
			<p class="text-[11px] text-[#6B7280] mt-0.5">Catatan permanen seluruh aktivitas admin</p>
		</div>
	</div>

	<SuspendOwnerFormCard
		{activeOwners}
		loading={loadingOwners}
		onSuspend={handleSuspend}
	/>

	<SuspendedOwnersListCard
		{suspendedOwners}
		loading={loadingOwners}
		onUnsuspend={handleUnsuspend}
	/>

	<AdminAuditLogTableCard
		data={auditData}
		loading={loadingAudit}
		actionFilter={auditActionFilter}
		searchQuery={auditSearch}
		onFilterChange={(act, q, p) => {
			auditActionFilter = act;
			auditSearch = q;
			auditPage = p;
			loadAuditLogs();
		}}
	/>
</div>
