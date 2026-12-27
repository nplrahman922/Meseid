<script lang="ts">
	import type {
		AdminOwnerPlanFilter,
		AdminOwnerStatusFilter,
		AdminOwnersSummaryCounts
	} from '../daftar-owner.types';

	interface Props {
		summary: AdminOwnersSummaryCounts | null;
		activeStatus: AdminOwnerStatusFilter;
		activePlan: AdminOwnerPlanFilter;
		loading?: boolean;
		onQuickStatus: (status: AdminOwnerStatusFilter) => void;
		onQuickPlan: (plan: AdminOwnerPlanFilter) => void;
		onRefresh: () => void;
	}

	let {
		summary,
		activeStatus,
		activePlan,
		loading = false,
		onQuickStatus,
		onQuickPlan,
		onRefresh
	}: Props = $props();
</script>

<header class="w-full space-y-4">
	<div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
		<div class="space-y-1.5">
			<div class="flex flex-wrap items-center gap-2">
				<h1 class="text-2xl sm:text-3xl font-inter font-normal text-[#1F2421] tabular-nums tracking-wide">
					Daftar Owner
				</h1>
				<span
					class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E9EFEA] text-[#1B4332] text-[11px] font-inter font-medium border border-[#1B4332]/30"
				>
					<span class="w-1.5 h-1.5 rounded-full bg-[#1B4332]"></span>
					<span>Zero-Knowledge · Metadata Tenant</span>
				</span>
			</div>
			<p class="text-sm font-inter text-[#4B5563]">
				Direktori seluruh tenant bisnis Meseid, status paket, kesehatan kanal, saldo kredit AI, serta aksi cepat billing.
			</p>
		</div>

		<button
			type="button"
			disabled={loading}
			onclick={onRefresh}
			title="Muat ulang data"
			aria-label="Muat ulang data"
			class="self-start lg:self-auto p-2 text-[#4B5563] bg-white border border-[#E4E6E2] rounded-xl hover:bg-[#F7F8F6] hover:text-[#1F2421] transition-colors cursor-pointer disabled:opacity-50 shrink-0"
		>
			<svg class="w-4 h-4 {loading ? 'animate-spin text-[#1B4332]' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M21 12a9 9 0 1 1-2.64-6.36" />
				<polyline points="21 3 21 9 15 9" />
			</svg>
		</button>
	</div>

	<div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
		<button
			type="button"
			onclick={() => {
				onQuickStatus('all');
				onQuickPlan('all');
			}}
			class="text-left rounded-xl border px-3.5 py-2.5 transition-colors cursor-pointer {activeStatus === 'all' && activePlan === 'all'
				? 'bg-[#E9EFEA]/70 border-[#1B4332]/50'
				: 'bg-white border-[#E4E6E2] hover:bg-[#F7F8F6]'}"
		>
			<div class="text-[11px] font-inter text-[#6B726D]">Total Owner</div>
			<div class="text-lg font-inter font-semibold text-[#1F2421] mt-0.5">
				{summary ? summary.totalOwners.toLocaleString('id-ID') : '—'}
			</div>
		</button>

		<button
			type="button"
			onclick={() => onQuickStatus(activeStatus === 'active' ? 'all' : 'active')}
			class="text-left rounded-xl border px-3.5 py-2.5 transition-colors cursor-pointer {activeStatus === 'active'
				? 'bg-[#E9EFEA]/70 border-[#1B4332]/50'
				: 'bg-white border-[#E4E6E2] hover:bg-[#F7F8F6]'}"
		>
			<div class="text-[11px] font-inter text-[#6B726D]">Status Aktif</div>
			<div class="text-lg font-inter font-semibold text-[#1B4332] mt-0.5">
				{summary ? summary.activeOwners.toLocaleString('id-ID') : '—'}
			</div>
		</button>

		<button
			type="button"
			onclick={() => onQuickStatus(activeStatus === 'suspended' ? 'all' : 'suspended')}
			class="text-left rounded-xl border px-3.5 py-2.5 transition-colors cursor-pointer {activeStatus === 'suspended'
				? 'bg-red-50 border-red-300'
				: 'bg-white border-[#E4E6E2] hover:bg-[#F7F8F6]'}"
		>
			<div class="text-[11px] font-inter text-[#6B726D]">Ditangguhkan</div>
			<div class="text-lg font-inter font-semibold text-red-600 mt-0.5">
				{summary ? summary.suspendedOwners.toLocaleString('id-ID') : '—'}
			</div>
		</button>

		<button
			type="button"
			onclick={() => onQuickPlan(activePlan === 'free' ? 'all' : 'free')}
			class="text-left rounded-xl border px-3.5 py-2.5 transition-colors cursor-pointer {activePlan === 'free'
				? 'bg-[#F4F5F3] border-[#9CA3AF]'
				: 'bg-white border-[#E4E6E2] hover:bg-[#F7F8F6]'}"
		>
			<div class="text-[11px] font-inter text-[#6B726D]">Paket Gratis</div>
			<div class="text-lg font-inter font-semibold text-[#374151] mt-0.5">
				{summary ? summary.freeOwners.toLocaleString('id-ID') : '—'}
			</div>
		</button>

		<button
			type="button"
			onclick={() => onQuickPlan(activePlan === 'pro_saldo' ? 'all' : 'pro_saldo')}
			class="text-left rounded-xl border px-3.5 py-2.5 transition-colors cursor-pointer {activePlan === 'pro_saldo'
				? 'bg-emerald-50 border-emerald-400'
				: 'bg-white border-[#E4E6E2] hover:bg-[#F7F8F6]'}"
		>
			<div class="text-[11px] font-inter text-[#6B726D]">Pro Saldo</div>
			<div class="text-lg font-inter font-semibold text-emerald-700 mt-0.5">
				{summary ? summary.proSaldoOwners.toLocaleString('id-ID') : '—'}
			</div>
		</button>

		<button
			type="button"
			onclick={() => onQuickPlan(activePlan === 'pro_unlimited' ? 'all' : 'pro_unlimited')}
			class="text-left rounded-xl border px-3.5 py-2.5 transition-colors cursor-pointer {activePlan === 'pro_unlimited'
				? 'bg-[#E9EFEA] border-[#1B4332]/60'
				: 'bg-white border-[#E4E6E2] hover:bg-[#F7F8F6]'}"
		>
			<div class="text-[11px] font-inter text-[#6B726D]">Pro Unlimited</div>
			<div class="text-lg font-inter font-semibold text-[#1B4332] mt-0.5">
				{summary ? summary.proUnlimitedOwners.toLocaleString('id-ID') : '—'}
			</div>
		</button>
	</div>

	<div class="w-full h-px bg-[#ECEEEB]"></div>
</header>
