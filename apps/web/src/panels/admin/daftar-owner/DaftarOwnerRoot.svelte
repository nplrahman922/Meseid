<script lang="ts">
	import { onDestroy, onMount, untrack } from 'svelte';
	import DaftarOwnerHeader from './components/DaftarOwnerHeader.svelte';
	import OwnerFilterBar from './components/OwnerFilterBar.svelte';
	import OwnersMetadataTable from './components/OwnersMetadataTable.svelte';
	import OwnerDetailDrawer from './components/OwnerDetailDrawer.svelte';
	import { fetchAdminOwnerDetail, fetchAdminOwners } from './daftar-owner-api.service';
	import { subscribeDomains } from '../../../lib/realtime/refresh-store';
	import type {
		AdminOwnerDetailPayload,
		AdminOwnerPlanFilter,
		AdminOwnerSortKey,
		AdminOwnerStatusFilter,
		ListAdminOwnersResult
	} from './daftar-owner.types';

	interface Props {
		refreshSignal?: number;
		onNavigateTab?: (tabId: string) => void;
	}

	let { refreshSignal = 0, onNavigateTab }: Props = $props();

	let searchInput = $state('');
	let appliedSearch = $state('');
	let statusFilter = $state<AdminOwnerStatusFilter>('all');
	let planFilter = $state<AdminOwnerPlanFilter>('all');
	let sortKey = $state<AdminOwnerSortKey>('newest');
	let page = $state(1);
	const limit = 20;

	let listData = $state<ListAdminOwnersResult | null>(null);
	let listLoading = $state(true);
	let listError = $state<string | null>(null);

	let selectedOwnerId = $state<string | null>(null);
	let ownerDetail = $state<AdminOwnerDetailPayload | null>(null);
	let detailLoading = $state(false);
	let detailError = $state<string | null>(null);

	let searchDebounceTimer: ReturnType<typeof setTimeout> | undefined;
	let lastHandledSignal = untrack(() => refreshSignal);

	async function loadOwners(targetPage = page, options?: { silent?: boolean }) {
		if (!options?.silent) listLoading = true;
		listError = null;
		try {
			listData = await fetchAdminOwners({
				search: appliedSearch,
				status: statusFilter,
				plan: planFilter,
				sort: sortKey,
				page: targetPage,
				limit
			});
			page = listData.pagination.page;
		} catch (err: any) {
			if (!options?.silent) listError = err?.message || 'Gagal memuat daftar owner.';
		} finally {
			if (!options?.silent) listLoading = false;
		}
	}

	async function loadOwnerDetail(ownerId: string, options?: { silent?: boolean }) {
		if (!options?.silent) detailLoading = true;
		detailError = null;
		try {
			ownerDetail = await fetchAdminOwnerDetail(ownerId);
		} catch (err: any) {
			if (!options?.silent) detailError = err?.message || 'Gagal memuat detail owner.';
		} finally {
			if (!options?.silent) detailLoading = false;
		}
	}

	function handleSearchInput(value: string) {
		searchInput = value;
		if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
		searchDebounceTimer = setTimeout(() => {
			appliedSearch = value.trim();
			page = 1;
			loadOwners(1);
		}, 300);
	}

	function handleStatusChange(next: AdminOwnerStatusFilter) {
		statusFilter = next;
		page = 1;
		loadOwners(1);
	}

	function handlePlanChange(next: AdminOwnerPlanFilter) {
		planFilter = next;
		page = 1;
		loadOwners(1);
	}

	function handleSortChange(next: AdminOwnerSortKey) {
		sortKey = next;
		page = 1;
		loadOwners(1);
	}

	function handleResetFilters() {
		if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
		searchInput = '';
		appliedSearch = '';
		statusFilter = 'all';
		planFilter = 'all';
		sortKey = 'newest';
		page = 1;
		loadOwners(1);
	}

	function handleSelectOwner(ownerId: string) {
		selectedOwnerId = ownerId;
		ownerDetail = null;
		loadOwnerDetail(ownerId);
	}

	function handleCloseDrawer() {
		selectedOwnerId = null;
		ownerDetail = null;
		detailError = null;
	}

	async function handleAfterMutation() {
		await loadOwners(page);
		if (selectedOwnerId) {
			await loadOwnerDetail(selectedOwnerId);
		}
	}

	onMount(() => {
		loadOwners(1);
		return subscribeDomains(['admin-owners', 'admin-governance', 'admin-billing'], () => {
			loadOwners(page, { silent: true });
			if (selectedOwnerId) loadOwnerDetail(selectedOwnerId, { silent: true });
		});
	});

	onDestroy(() => {
		if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
	});

	$effect(() => {
		const sig = refreshSignal;
		if (sig > 0 && sig !== lastHandledSignal) {
			lastHandledSignal = sig;
			untrack(() => {
				loadOwners(page);
				if (selectedOwnerId) loadOwnerDetail(selectedOwnerId);
			});
		}
	});
</script>

<div class="w-full max-w-6xl mx-auto space-y-5 pb-10">
	<DaftarOwnerHeader
		summary={listData?.summary ?? null}
		activeStatus={statusFilter}
		activePlan={planFilter}
		loading={listLoading}
		onQuickStatus={handleStatusChange}
		onQuickPlan={handlePlanChange}
		onRefresh={() => loadOwners(page)}
	/>

	<OwnerFilterBar
		{searchInput}
		status={statusFilter}
		plan={planFilter}
		sort={sortKey}
		totalFiltered={listData?.pagination.total ?? 0}
		loading={listLoading}
		onSearchInput={handleSearchInput}
		onStatusChange={handleStatusChange}
		onPlanChange={handlePlanChange}
		onSortChange={handleSortChange}
		onReset={handleResetFilters}
	/>

	{#if listError}
		<div class="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs sm:text-sm font-inter text-red-700 flex items-center justify-between gap-3">
			<span>{listError}</span>
			<button
				type="button"
				onclick={() => loadOwners(page)}
				class="px-3 py-1 rounded-lg bg-white border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer shrink-0"
			>
				Coba Lagi
			</button>
		</div>
	{/if}

	<OwnersMetadataTable
		items={listData?.items ?? []}
		fxRateIdr={listData?.fxRateIdr ?? 16500}
		page={listData?.pagination.page ?? page}
		limit={listData?.pagination.limit ?? limit}
		total={listData?.pagination.total ?? 0}
		totalPages={listData?.pagination.totalPages ?? 1}
		loading={listLoading}
		{selectedOwnerId}
		onSelectOwner={handleSelectOwner}
		onChangePage={(nextPage) => loadOwners(nextPage)}
	/>

	<OwnerDetailDrawer
		open={Boolean(selectedOwnerId)}
		detail={ownerDetail}
		loading={detailLoading}
		errorMessage={detailError}
		onClose={handleCloseDrawer}
		onRetry={() => selectedOwnerId && loadOwnerDetail(selectedOwnerId)}
		onMutated={handleAfterMutation}
		{onNavigateTab}
	/>
</div>
