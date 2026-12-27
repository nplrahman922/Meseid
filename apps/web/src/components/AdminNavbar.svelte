<script lang="ts">
	import MeseidBrandLogo from './MeseidBrandLogo.svelte';

	interface Props {
		breadcrumb?: string;
		adminName?: string;
		dateText?: string;
		onRefresh?: () => void;
		onHelpClick?: () => void;
		onToggleSidebar?: () => void;
	}

	let {
		breadcrumb = 'System Admin / Ringkasan',
		adminName = 'System Admin',
		dateText = '',
		onRefresh,
		onHelpClick,
		onToggleSidebar
	}: Props = $props();

	let isRefreshing = $state(false);

	function handleRefreshClick() {
		isRefreshing = true;
		onRefresh?.();
		setTimeout(() => (isRefreshing = false), 600);
	}
</script>

<header class="w-full bg-white border-b border-[#ECEEEB] h-14 flex items-center justify-between px-4 sm:px-6 select-none z-20 shrink-0 gap-3">
	<!-- Desktop Left: Breadcrumb + Metadata Privacy Pill -->
	<div class="hidden md:flex items-center gap-3 min-w-0">
		<span class="font-inter text-[13px] font-medium text-[#1F2421] truncate">
			{breadcrumb}
		</span>

		<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E9EFEA] border border-[#D5E2D9] text-[11px] font-inter font-medium text-[#1B4332] shrink-0">
			<svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
			</svg>
			<span>Mode Metadata (Privasi RLS Terjaga)</span>
		</span>
	</div>

	<!-- Mobile Header -->
	<div class="flex md:hidden items-center justify-between w-full gap-2">
		<a href="/dashboard-admin" class="inline-flex items-center gap-2 shrink-0">
			<MeseidBrandLogo class="h-7 w-auto" />
			<span class="px-1.5 py-0.5 rounded-md bg-[#E4ECE7] text-[#1B4332] text-[10px] font-inter font-semibold">
				ADMIN
			</span>
		</a>

		<div class="flex items-center gap-1.5">
			<button
				type="button"
				onclick={handleRefreshClick}
				class="p-2 rounded-xl border border-[#E2E5E1] bg-white text-[#525A55] cursor-pointer"
				aria-label="Perbarui status"
			>
				<svg class="w-4 h-4 {isRefreshing ? 'animate-spin text-[#1B4332]' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<path d="M21 12a9 9 0 1 1-2.64-6.36" />
					<polyline points="21 3 21 9 15 9" />
				</svg>
			</button>

			<button
				type="button"
				onclick={onToggleSidebar}
				class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#E2E5E1] bg-[#F4F5F3] text-xs font-inter font-medium text-[#1F2421] cursor-pointer"
				aria-label="Buka menu navigasi admin"
			>
				<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<line x1="4" y1="6" x2="20" y2="6" />
					<line x1="4" y1="12" x2="20" y2="12" />
					<line x1="4" y1="18" x2="20" y2="18" />
				</svg>
				<span>Menu</span>
			</button>
		</div>
	</div>

	<!-- Desktop Right Actions -->
	<div class="hidden md:flex items-center gap-2.5 shrink-0">
		<button
			type="button"
			onclick={handleRefreshClick}
			title="Segarkan data admin"
			class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#F4F5F3] border border-[#E2E5E1] text-xs font-inter font-medium text-[#3F4944] transition-colors cursor-pointer"
		>
			<svg class="w-3.5 h-3.5 text-[#1B4332] {isRefreshing ? 'animate-spin' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M21 12a9 9 0 1 1-2.64-6.36" />
				<polyline points="21 3 21 9 15 9" />
			</svg>
			<span>Perbarui</span>
		</button>

		<button
			type="button"
			onclick={onHelpClick}
			title="Bantuan operasional admin"
			class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#F4F5F3] border border-[#E2E5E1] text-xs font-inter font-medium text-[#3F4944] transition-colors cursor-pointer"
		>
			<svg class="w-3.5 h-3.5 text-[#6B726D]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<circle cx="12" cy="12" r="10" />
				<path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
				<line x1="12" y1="17" x2="12.01" y2="17" />
			</svg>
			<span>Bantuan</span>
		</button>

		{#if dateText}
			<span
				title={adminName}
				class="hidden xl:inline-block pl-2 border-l border-[#E4E6E2] font-inter text-xs text-[#6B726D] whitespace-nowrap"
			>
				{dateText}
			</span>
		{/if}
	</div>
</header>
