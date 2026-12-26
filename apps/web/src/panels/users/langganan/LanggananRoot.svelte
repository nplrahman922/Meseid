<script lang="ts">
	import { onMount } from 'svelte';
	import { authState, checkAuth } from '../../../auth/authStore';
	import { subscribeDomains } from '../../../lib/realtime/refresh-store';
	import LanggananHeader from './components/LanggananHeader.svelte';
	import StatusAndToggleCard from './components/StatusAndToggleCard.svelte';
	import PaketPricingCards from './components/PaketPricingCards.svelte';
	import TokenUsageAndTopupCard from './components/TokenUsageAndTopupCard.svelte';
	import RiwayatPembayaranCard from './components/RiwayatPembayaranCard.svelte';
	import {
		createMidtransCheckout,
		fetchBillingPackages,
		fetchBillingSummary,
		fetchCreditLedger,
		fetchPaymentHistory,
		reconcilePendingOrder
	} from './langganan-api.service';
	import type {
		BillingPackagesData,
		BillingSummaryData,
		CheckoutSessionResult,
		CreditLedgerItem,
		PaymentHistoryItem
	} from './langganan.types';

	interface Props {
		businessName?: string;
		role?: string;
		dateText?: string;
	}

	let {
		businessName = 'Usaha Anda',
		role = 'Owner',
		dateText = ''
	}: Props = $props();

	let isYearlyBilling = $state(false);
	let loading = $state(true);
	let syncingPayment = $state(false);
	let busyOrder = $state(false);
	let toastMessage = $state('');
	let summary = $state<BillingSummaryData | null>(null);
	let packages = $state<BillingPackagesData | null>(null);
	let payments = $state<PaymentHistoryItem[]>([]);
	let ledger = $state<CreditLedgerItem[]>([]);
	let lastCheckout = $state<CheckoutSessionResult | null>(null);

	let proMonthly = $derived(
		packages?.plans.find((p) => p.planName === 'pro' && p.billingPeriod === 'monthly') || null
	);
	let proYearly = $derived(
		packages?.plans.find((p) => p.planName === 'pro' && p.billingPeriod === 'yearly') || null
	);

	// Pantau apakah masih ada transaksi pending yang belum kedaluwarsa
	let activePendingOrderId = $derived.by(() => {
		if (lastCheckout?.orderId) return lastCheckout.orderId;
		const now = Date.now();
		const pending = payments.find(
			(p) => p.status === 'pending' && (!p.quoteExpiresAt || new Date(p.quoteExpiresAt).getTime() > now)
		);
		return pending?.orderId || null;
	});

	function showToast(msg: string) {
		toastMessage = msg;
		setTimeout(() => {
			if (toastMessage === msg) toastMessage = '';
		}, 5000);
	}

	async function loadAllBilling(options?: { silent?: boolean; checkOrderId?: string | null }) {
		if (!options?.silent) loading = true;
		try {
			const watchedOrderId = options?.checkOrderId ?? activePendingOrderId;
			let reconciledPaid = false;

			if (watchedOrderId) {
				try {
					const rec = await reconcilePendingOrder(watchedOrderId);
					if (rec?.reconciled && (rec.status === 'settlement' || rec.status === 'capture')) {
						reconciledPaid = true;
					}
				} catch {
					// Abaikan kegagalan rekonsiliasi sementara, lanjut baca status DB
				}
			}

			const [sumSettled, pkgSettled, paySettled, ledSettled] = await Promise.allSettled([
				fetchBillingSummary(),
				fetchBillingPackages(),
				fetchPaymentHistory(30),
				fetchCreditLedger(40)
			]);

			const prevPendingId = activePendingOrderId;
			if (sumSettled.status === 'fulfilled') summary = sumSettled.value;
			if (pkgSettled.status === 'fulfilled') packages = pkgSettled.value;
			if (paySettled.status === 'fulfilled') payments = paySettled.value || [];
			if (ledSettled.status === 'fulfilled') ledger = ledSettled.value || [];

			const failedCall = [sumSettled, pkgSettled, paySettled, ledSettled].find(
				(r): r is PromiseRejectedResult => r.status === 'rejected'
			);
			if (failedCall && !options?.silent) {
				showToast(failedCall.reason?.message || 'Sebagian data langganan gagal dimuat.');
			}

			const trackedId = lastCheckout?.orderId || prevPendingId;
			let didRefreshAuth = false;
			if (trackedId) {
				const matched = payments.find((p) => p.orderId === trackedId);
				if (matched && (matched.status === 'settlement' || matched.status === 'capture')) {
					lastCheckout = null;
					await checkAuth({ silent: true });
					didRefreshAuth = true;
					showToast(`Pembayaran ${trackedId} berhasil! Saldo & status paket langsung aktif.`);
				} else if (
					matched &&
					(matched.status === 'expire' || matched.status === 'cancel' || matched.status === 'deny')
				) {
					lastCheckout = null;
					if (reconciledPaid === false) {
						showToast(`Pesanan ${trackedId} berstatus ${matched.status}.`);
					}
				}
			} else if (reconciledPaid) {
				await checkAuth({ silent: true });
				didRefreshAuth = true;
			}

			// Sinkronkan $authState global jika status Pro berubah lewat Admin / webhook sebelum tab dibuka
			if (!didRefreshAuth && summary) {
				const authIsPro =
					$authState.subscription?.plan_name?.toLowerCase() === 'pro' &&
					$authState.subscription?.status === 'active' &&
					(!$authState.subscription?.current_period_end ||
						new Date($authState.subscription.current_period_end).getTime() > Date.now());
				if (Boolean(summary.wallet?.isPro) !== authIsPro) {
					await checkAuth({ silent: true });
				}
			}
		} catch (e: any) {
			if (!options?.silent) {
				showToast(e?.message || 'Gagal memuat status langganan.');
			}
		} finally {
			if (!options?.silent) loading = false;
		}
	}

	async function handleManualCheckStatus() {
		syncingPayment = true;
		try {
			await loadAllBilling({ silent: true, checkOrderId: activePendingOrderId });
		} finally {
			syncingPayment = false;
		}
	}

	function handleToggleYearly(yearly: boolean) {
		isYearlyBilling = yearly;
		showToast(`Mode tagihan diubah ke ${yearly ? 'Tahunan ($50.00/thn)' : 'Bulanan ($5.00/bln)'}.`);
	}

	async function runCheckout(params: {
		productType: 'subscription' | 'topup';
		billingPeriod?: 'monthly' | 'yearly';
		packageCode?: string;
	}) {
		busyOrder = true;
		try {
			const res = await createMidtransCheckout(params);
			lastCheckout = res;
			showToast(
				`Tagihan ${res.orderId} (harga terkunci Rp ${res.lockedAmountIdr.toLocaleString('id-ID')}) dibuat. Memantau pembayaran otomatis...`
			);
			await loadAllBilling({ silent: true, checkOrderId: null });
			if (res.redirectUrl && typeof window !== 'undefined') {
				window.open(res.redirectUrl, '_blank', 'noopener');
			}
		} catch (e: any) {
			showToast(e?.message || 'Gagal membuat transaksi Midtrans.');
		} finally {
			busyOrder = false;
		}
	}

	function handleViewReceipt(item: PaymentHistoryItem) {
		showToast(
			`${item.orderId} · Rp ${item.grossAmountIdr.toLocaleString('id-ID')} · Status: ${item.status} (Kurs ${item.fxRateLocked ? `Rp ${item.fxRateLocked.toLocaleString('id-ID')}` : '-'})`
		);
	}

	// Polling otomatis tiap 4 detik hanya saat ada transaksi pending aktif (berhenti otomatis saat lunas)
	$effect(() => {
		const pendingId = activePendingOrderId;
		if (!pendingId || typeof window === 'undefined') return;
		let attempts = 0;
		const timer = window.setInterval(() => {
			attempts++;
			if (attempts > 75) {
				window.clearInterval(timer);
				return;
			}
			loadAllBilling({ silent: true, checkOrderId: pendingId });
		}, 4000);
		return () => window.clearInterval(timer);
	});

	onMount(() => {
		loadAllBilling();

		const handleReturnFocus = () => {
			if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
			loadAllBilling({ silent: true, checkOrderId: activePendingOrderId });
		};

		window.addEventListener('focus', handleReturnFocus);
		document.addEventListener('visibilitychange', handleReturnFocus);
		const unsubDomain = subscribeDomains(['langganan', 'auth'], () => {
			loadAllBilling({ silent: true, checkOrderId: activePendingOrderId });
		});
		return () => {
			unsubDomain();
			window.removeEventListener('focus', handleReturnFocus);
			document.removeEventListener('visibilitychange', handleReturnFocus);
		};
	});
</script>

<div class="max-w-6xl mx-auto space-y-6 sm:space-y-8">
	<LanggananHeader {businessName} {role} {dateText} />

	<StatusAndToggleCard {summary} />

	<!-- 1. Headline Utama: Dompet Kredit & Kuota AI + Top-Up -->
	<TokenUsageAndTopupCard
		wallet={summary?.wallet || null}
		fx={packages?.fx || summary?.fx || null}
		topupPackages={packages?.topupPackages || []}
		{busyOrder}
		onBuyTopup={(packageCode) => runCheckout({ productType: 'topup', packageCode })}
		onUpgradePro={() => runCheckout({ productType: 'subscription', billingPeriod: isYearlyBilling ? 'yearly' : 'monthly' })}
	/>

	{#if lastCheckout || activePendingOrderId}
		<div class="bg-[#F0FDF4] border border-[#BBF7D0] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
			<div class="space-y-0.5 text-[#14532D] font-mono">
				<div class="font-semibold flex items-center gap-2">
					<span class="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
					Menunggu Pembayaran: {lastCheckout?.orderId || activePendingOrderId}
				</div>
				<div>
					{#if lastCheckout}
						Total terkunci: Rp {lastCheckout.lockedAmountIdr.toLocaleString('id-ID')} · Berlaku hingga {new Date(lastCheckout.quoteExpiresAt).toLocaleTimeString('id-ID')} ·
					{/if}
					Saldo akan bertambah otomatis tanpa refresh setelah bayar.
				</div>
			</div>
			<div class="flex flex-wrap items-center gap-2">
				<button
					type="button"
					disabled={syncingPayment}
					onclick={handleManualCheckStatus}
					class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#86EFAC] bg-white hover:bg-emerald-50 text-[#14532D] font-medium cursor-pointer disabled:opacity-50"
				>
					<svg class="w-3.5 h-3.5 shrink-0 {syncingPayment ? 'animate-spin' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M21 12a9 9 0 1 1-2.64-6.36" />
						<polyline points="21 3 21 9 15 9" />
					</svg>
					<span>{syncingPayment ? 'Memeriksa...' : 'Cek Status Sekarang'}</span>
				</button>
				{#if lastCheckout?.redirectUrl}
					<a
						href={lastCheckout.redirectUrl}
						target="_blank"
						rel="noopener"
						class="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-medium"
					>
						<span>Buka Halaman Bayar Midtrans</span>
						<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<line x1="7" y1="17" x2="17" y2="7" />
							<polyline points="7 7 17 7 17 17" />
						</svg>
					</a>
				{/if}
			</div>
		</div>
	{/if}

	<!-- 2. Paket Langganan Usaha -->
	<PaketPricingCards
		bind:isYearly={isYearlyBilling}
		wallet={summary?.wallet || null}
		{proMonthly}
		{proYearly}
		{busyOrder}
		onToggle={handleToggleYearly}
		onSelectPro={(interval) => runCheckout({ productType: 'subscription', billingPeriod: interval })}
	/>

	<!-- 3. Riwayat Pembayaran & Mutasi -->
	<RiwayatPembayaranCard {payments} {ledger} {loading} onViewReceipt={handleViewReceipt} />

	{#if toastMessage}
		<div class="fixed bottom-6 right-6 z-50 max-w-md bg-[#111111] text-white text-xs px-4 py-2.5 rounded-xl shadow-lg border border-gray-700 font-mono">
			{toastMessage}
		</div>
	{/if}
</div>
