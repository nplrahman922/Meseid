<script lang="ts">
	import { onDestroy, onMount, untrack } from 'svelte';
	import { subscribeDomains } from '../../../lib/realtime/refresh-store';
	import FxAndPlansSummaryCard from './components/FxAndPlansSummaryCard.svelte';
	import EditPricingModal from './components/EditPricingModal.svelte';
	import FreeQuotaPolicyCard from './components/FreeQuotaPolicyCard.svelte';
	import OwnerCreditGrantCard from './components/OwnerCreditGrantCard.svelte';
	import MidtransTransactionsCard from './components/MidtransTransactionsCard.svelte';
	import { fetchAdminOwners } from '../daftar-owner/daftar-owner-api.service';
	import type { AdminOwnerListItem } from '../daftar-owner/daftar-owner.types';
	import {
		fetchAdminPayments,
		fetchFreePolicies,
		fetchFxAndPricing,
		reconcileAdminPayment,
		resetAllPricingAuto,
		resetPlanPriceAuto,
		resetTopupPackageAuto,
		saveFreePolicy,
		updatePlanPrice,
		updateTopupPackage
	} from './kuota-paket-api.service';
	import type {
		AdminFxAndPricingPayload,
		AdminPaymentsListResponse,
		AdminPlanPriceItem,
		AdminTopupPackageItem,
		FreeQuotaPolicyItem,
		UpsertFreePolicyPayload
	} from './kuota-paket.types';

	interface Props {
		refreshSignal?: number;
	}

	let { refreshSignal = 0 }: Props = $props();

	let pricingData = $state<AdminFxAndPricingPayload | null>(null);
	let policies = $state<FreeQuotaPolicyItem[]>([]);
	let owners = $state<AdminOwnerListItem[]>([]);
	let payments = $state<AdminPaymentsListResponse | null>(null);

	let loading = $state(true);
	let notice = $state<{ type: 'success' | 'error'; text: string } | null>(null);

	let editingPricing = $state<
		{ kind: 'plan'; item: AdminPlanPriceItem } | { kind: 'topup'; item: AdminTopupPackageItem } | null
	>(null);
	let savingPricing = $state(false);
	let pricingModalError = $state<string | null>(null);
	let busyPricingId = $state<string | null>(null);
	let resettingAll = $state(false);
	let savingPolicy = $state(false);

	let payStatusFilter = $state('all');
	let paySearchInput = $state('');
	let payAppliedSearch = $state('');
	let payPage = $state(1);
	let reconcilingOrderId = $state<string | null>(null);

	let payDebounce: ReturnType<typeof setTimeout> | undefined;
	let lastHandledSignal = untrack(() => refreshSignal);

	async function loadPayments(targetPage = payPage, options?: { silent?: boolean }) {
		try {
			payments = await fetchAdminPayments({
				status: payStatusFilter,
				search: payAppliedSearch,
				page: targetPage,
				limit: 15
			});
			payPage = payments.pagination.page;
		} catch (err: any) {
			if (!options?.silent) {
				notice = { type: 'error', text: err?.message || 'Gagal memuat transaksi Midtrans.' };
			}
		}
	}

	async function loadAll(options?: { silent?: boolean }) {
		if (!options?.silent) loading = true;
		try {
			const [fxRes, polRes, ownerRes] = await Promise.all([
				fetchFxAndPricing(),
				fetchFreePolicies(),
				fetchAdminOwners({ limit: 100 })
			]);
			pricingData = fxRes;
			policies = polRes;
			owners = ownerRes.items;
			await loadPayments(payPage, options);
		} catch (err: any) {
			if (!options?.silent) {
				notice = { type: 'error', text: err?.message || 'Gagal memuat data Kuota & Paket.' };
			}
		} finally {
			if (!options?.silent) loading = false;
		}
	}

	async function handleSavePlan(
		id: string,
		body: { basePriceUsd: number; monthlyCreditUsd: number; manualPriceIdr: number | null; reason?: string }
	) {
		savingPricing = true;
		pricingModalError = null;
		try {
			const msg = await updatePlanPrice(id, body);
			editingPricing = null;
			notice = { type: 'success', text: msg };
			pricingData = await fetchFxAndPricing();
		} catch (err: any) {
			pricingModalError = err?.message || 'Gagal menyimpan harga paket.';
		} finally {
			savingPricing = false;
		}
	}

	async function handleSaveTopup(
		id: string,
		body: {
			displayName: string;
			basePriceUsd: number;
			creditUsdAmount: number;
			manualPriceIdr: number | null;
			durationDays: number;
			isActive: boolean;
			reason?: string;
		}
	) {
		savingPricing = true;
		pricingModalError = null;
		try {
			const msg = await updateTopupPackage(id, body);
			editingPricing = null;
			notice = { type: 'success', text: msg };
			pricingData = await fetchFxAndPricing();
		} catch (err: any) {
			pricingModalError = err?.message || 'Gagal menyimpan paket top-up.';
		} finally {
			savingPricing = false;
		}
	}

	async function handleResetPlanAuto(plan: AdminPlanPriceItem) {
		busyPricingId = plan.id;
		try {
			const msg = await resetPlanPriceAuto(plan.id);
			editingPricing = null;
			notice = { type: 'success', text: msg };
			pricingData = await fetchFxAndPricing();
		} catch (err: any) {
			notice = { type: 'error', text: err?.message || 'Gagal reset harga paket.' };
		} finally {
			busyPricingId = null;
		}
	}

	async function handleResetTopupAuto(pkg: AdminTopupPackageItem) {
		busyPricingId = pkg.id;
		try {
			const msg = await resetTopupPackageAuto(pkg.id);
			editingPricing = null;
			notice = { type: 'success', text: msg };
			pricingData = await fetchFxAndPricing();
		} catch (err: any) {
			notice = { type: 'error', text: err?.message || 'Gagal reset paket top-up.' };
		} finally {
			busyPricingId = null;
		}
	}

	async function handleResetAllAuto() {
		resettingAll = true;
		try {
			const msg = await resetAllPricingAuto();
			notice = { type: 'success', text: msg };
			pricingData = await fetchFxAndPricing();
		} catch (err: any) {
			notice = { type: 'error', text: err?.message || 'Gagal reset seluruh harga.' };
		} finally {
			resettingAll = false;
		}
	}

	async function handleSavePolicy(payload: UpsertFreePolicyPayload) {
		savingPolicy = true;
		try {
			const msg = await saveFreePolicy(payload);
			notice = { type: 'success', text: msg };
			policies = await fetchFreePolicies();
		} catch (err: any) {
			notice = { type: 'error', text: err?.message || 'Gagal menyimpan kebijakan kuota Free.' };
		} finally {
			savingPolicy = false;
		}
	}

	async function handleReconcile(orderId: string) {
		reconcilingOrderId = orderId;
		try {
			const msg = await reconcileAdminPayment(orderId);
			notice = { type: 'success', text: msg };
			await loadPayments(payPage);
			const ownerRes = await fetchAdminOwners({ limit: 100 });
			owners = ownerRes.items;
		} catch (err: any) {
			notice = { type: 'error', text: err?.message || 'Gagal sinkronisasi Midtrans.' };
		} finally {
			reconcilingOrderId = null;
		}
	}

	onMount(() => {
		loadAll();
		return subscribeDomains(['admin-billing', 'admin-owners'], () => loadAll({ silent: true }));
	});

	onDestroy(() => {
		if (payDebounce) clearTimeout(payDebounce);
	});

	$effect(() => {
		const sig = refreshSignal;
		if (sig > 0 && sig !== lastHandledSignal) {
			lastHandledSignal = sig;
			untrack(() => {
				loadAll();
			});
		}
	});
</script>

<div class="w-full max-w-6xl mx-auto space-y-6 pb-10">
	<header class="w-full space-y-4">
		<div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
			<div class="space-y-1.5">
				<div class="flex flex-wrap items-center gap-2">
					<h1 class="text-2xl sm:text-3xl font-intel font-normal text-[#111111] tracking-wide">
						Kuota & Paket
					</h1>
					<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E8F9E6] text-[#0E6B2B] text-[11px] font-inter font-medium border border-[#1ED10E]/30">
						<span class="w-1.5 h-1.5 rounded-full bg-[#1ED10E]"></span>
						<span>FX Oracle · Ekonomi & Billing</span>
					</span>
				</div>
				<p class="text-sm font-inter text-[#4B5563]">
					Kendali tarif paket langganan & top-up (Otomatis FX Oracle atau Override Manual IDR), kebijakan kuota Gratis, grant kredit AI, dan rekonsiliasi Midtrans.
				</p>
			</div>

			<button
				type="button"
				disabled={loading}
				onclick={() => loadAll()}
				title="Muat ulang data"
				aria-label="Muat ulang data"
				class="self-start lg:self-auto p-2 text-[#4B5563] bg-white border border-[#E5E7EB] rounded-xl hover:bg-[#F9FAFB] hover:text-[#111111] cursor-pointer disabled:opacity-50 shrink-0"
			>
				<svg class="w-4 h-4 {loading ? 'animate-spin text-[#0E6B2B]' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M21 12a9 9 0 1 1-2.64-6.36" />
					<polyline points="21 3 21 9 15 9" />
				</svg>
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

	{#if notice}
		<div
			class="rounded-xl px-4 py-3 text-xs sm:text-sm font-inter border flex items-center justify-between gap-3 {notice.type === 'success'
				? 'bg-[#E8F9E6] border-[#1ED10E]/40 text-[#0E6B2B]'
				: 'bg-red-50 border-red-200 text-red-700'}"
		>
			<span>{notice.text}</span>
			<button type="button" onclick={() => (notice = null)} title="Tutup" aria-label="Tutup notifikasi" class="p-1 rounded-lg hover:bg-black/5 cursor-pointer shrink-0">
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
			</button>
		</div>
	{/if}

	<FxAndPlansSummaryCard
		data={pricingData}
		{loading}
		busyId={busyPricingId}
		{resettingAll}
		onEditPlan={(item) => {
			pricingModalError = null;
			editingPricing = { kind: 'plan', item };
		}}
		onResetPlanAuto={handleResetPlanAuto}
		onEditTopup={(item) => {
			pricingModalError = null;
			editingPricing = { kind: 'topup', item };
		}}
		onResetTopupAuto={handleResetTopupAuto}
		onResetAllAuto={handleResetAllAuto}
	/>

	<FreeQuotaPolicyCard
		{policies}
		{owners}
		fxRateIdr={pricingData?.fx.appliedRateIdr ?? 16500}
		saving={savingPolicy}
		onSavePolicy={handleSavePolicy}
	/>

	<OwnerCreditGrantCard
		{owners}
		fxRateIdr={pricingData?.fx.appliedRateIdr ?? 16500}
		onMutated={async () => {
			const ownerRes = await fetchAdminOwners({ limit: 100 });
			owners = ownerRes.items;
		}}
	/>

	<MidtransTransactionsCard
		{payments}
		statusFilter={payStatusFilter}
		searchInput={paySearchInput}
		{loading}
		{reconcilingOrderId}
		onStatusChange={(s) => {
			payStatusFilter = s;
			payPage = 1;
			loadPayments(1);
		}}
		onSearchInput={(val) => {
			paySearchInput = val;
			if (payDebounce) clearTimeout(payDebounce);
			payDebounce = setTimeout(() => {
				payAppliedSearch = val.trim();
				payPage = 1;
				loadPayments(1);
			}, 300);
		}}
		onPageChange={(p) => loadPayments(p)}
		onReconcile={handleReconcile}
	/>

	<EditPricingModal
		target={editingPricing}
		fx={pricingData?.fx ?? null}
		saving={savingPricing}
		errorMessage={pricingModalError}
		onClose={() => (editingPricing = null)}
		onSavePlan={handleSavePlan}
		onSaveTopup={handleSaveTopup}
		onResetAuto={async (t) => {
			if (t.kind === 'plan') await handleResetPlanAuto(t.item);
			else await handleResetTopupAuto(t.item);
		}}
	/>
</div>
