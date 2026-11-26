<script lang="ts">
	import type {
		AdminOwnerPlanFilter,
		AdminOwnerSortKey,
		AdminOwnerStatusFilter
	} from '../daftar-owner.types';

	interface Props {
		searchInput: string;
		status: AdminOwnerStatusFilter;
		plan: AdminOwnerPlanFilter;
		sort: AdminOwnerSortKey;
		totalFiltered: number;
		loading?: boolean;
		onSearchInput: (value: string) => void;
		onStatusChange: (status: AdminOwnerStatusFilter) => void;
		onPlanChange: (plan: AdminOwnerPlanFilter) => void;
		onSortChange: (sort: AdminOwnerSortKey) => void;
		onReset: () => void;
	}

	let {
		searchInput,
		status,
		plan,
		sort,
		totalFiltered,
		loading = false,
		onSearchInput,
		onStatusChange,
		onPlanChange,
		onSortChange,
		onReset
	}: Props = $props();

	let hasActiveFilters = $derived(
		searchInput.trim().length > 0 || status !== 'all' || plan !== 'all' || sort !== 'newest'
	);
</script>

<section
	aria-label="Filter dan pencarian daftar owner"
	class="rounded-2xl bg-white border border-[#E5E7EB] p-4 shadow-2xs space-y-3"
>
	<div class="grid grid-cols-1 md:grid-cols-12 gap-3">
		<div class="md:col-span-5 relative">
			<label for="admin-owner-search" class="sr-only">Cari bisnis, email, atau UUID owner</label>
			<svg
				class="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
				fill="none"
				viewBox="0 0 24 24"
				stroke="currentColor"
			>
				<path
					stroke-linecap="round"
					stroke-linejoin="round"
					stroke-width="2"
					d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 105.25 5.25a7.5 7.5 0 0011.4 11.4z"
				/>
			</svg>
			<input
				id="admin-owner-search"
				type="search"
				value={searchInput}
				oninput={(e) => onSearchInput(e.currentTarget.value)}
				placeholder="Cari nama bisnis, email Gmail, atau Owner UUID..."
				class="w-full pl-9 pr-3 py-2 text-xs sm:text-sm font-inter text-[#111111] bg-[#FAFAFA] border border-[#E5E7EB] rounded-xl focus:outline-none focus:border-[#0E6B2B] focus:bg-white transition-colors"
			/>
		</div>

		<div class="md:col-span-2 relative">
			<label for="admin-owner-status" class="sr-only">Filter status akun</label>
			<svg class="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><polyline points="9 12 11 14 15 10" /></svg>
			<select
				id="admin-owner-status"
				value={status}
				disabled={loading}
				onchange={(e) => onStatusChange(e.currentTarget.value as AdminOwnerStatusFilter)}
				class="w-full pl-8 pr-3 py-2 text-xs font-inter text-[#111827] bg-[#FAFAFA] border border-[#E5E7EB] rounded-xl focus:outline-none focus:border-[#0E6B2B] focus:bg-white cursor-pointer"
			>
				<option value="all">Semua Status</option>
				<option value="active">Aktif</option>
				<option value="suspended">Ditangguhkan</option>
			</select>
		</div>

		<div class="md:col-span-2 relative">
			<label for="admin-owner-plan" class="sr-only">Filter paket langganan</label>
			<svg class="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" /><polyline points="3.27 6.96 12 12.01 20.73 6.96" /><line x1="12" y1="22.08" x2="12" y2="12" /></svg>
			<select
				id="admin-owner-plan"
				value={plan}
				disabled={loading}
				onchange={(e) => onPlanChange(e.currentTarget.value as AdminOwnerPlanFilter)}
				class="w-full pl-8 pr-3 py-2 text-xs font-inter text-[#111827] bg-[#FAFAFA] border border-[#E5E7EB] rounded-xl focus:outline-none focus:border-[#0E6B2B] focus:bg-white cursor-pointer"
			>
				<option value="all">Semua Paket</option>
				<option value="free">Gratis</option>
				<option value="pro_saldo">Pro Saldo</option>
				<option value="pro_unlimited">Pro Unlimited</option>
			</select>
		</div>

		<div class="md:col-span-3 relative">
			<label for="admin-owner-sort" class="sr-only">Urutkan daftar owner</label>
			<svg class="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6" /><line x1="6" y1="12" x2="18" y2="12" /><line x1="10" y1="18" x2="14" y2="18" /></svg>
			<select
				id="admin-owner-sort"
				value={sort}
				disabled={loading}
				onchange={(e) => onSortChange(e.currentTarget.value as AdminOwnerSortKey)}
				class="w-full pl-8 pr-3 py-2 text-xs font-inter text-[#111827] bg-[#FAFAFA] border border-[#E5E7EB] rounded-xl focus:outline-none focus:border-[#0E6B2B] focus:bg-white cursor-pointer"
			>
				<option value="newest">Urut: Terbaru Bergabung</option>
				<option value="usage_30d">Urut: Aktivitas AI 30h Tertinggi</option>
				<option value="credit_desc">Urut: Saldo Kredit AI Tertinggi</option>
			</select>
		</div>
	</div>

	<div class="flex flex-wrap items-center justify-between gap-2 text-xs font-inter text-[#6B7280]">
		<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAFAFA] border border-[#F3F4F6]">
			<svg class="w-3.5 h-3.5 text-[#0E6B2B] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
			<span>Ditemukan <strong class="text-[#111111]">{totalFiltered.toLocaleString('id-ID')}</strong> tenant sesuai filter</span>
		</span>

		{#if hasActiveFilters}
			<button
				type="button"
				onclick={onReset}
				class="inline-flex items-center gap-1 text-[#0E6B2B] hover:underline font-medium cursor-pointer"
			>
				<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="1 4 1 10 7 10" /><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" /></svg>
				<span>Reset Filter</span>
			</button>
		{/if}
	</div>
</section>
