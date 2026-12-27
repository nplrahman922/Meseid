<script lang="ts">
	import MeseidBrandLogo from './MeseidBrandLogo.svelte';

	interface Props {
		breadcrumb?: string;
		dateText?: string;
		isPro?: boolean;
		isCopilotOpen?: boolean;
		onToggleSidebar?: () => void;
		onToggleCopilot?: () => void;
		onOpenSearch?: () => void;
		onHelpClick?: () => void;
		onRefresh?: () => void;
	}

	let {
		breadcrumb = 'Owner / Beranda',
		dateText = '',
		isPro = false,
		isCopilotOpen = false,
		onToggleSidebar,
		onToggleCopilot,
		onOpenSearch,
		onHelpClick,
		onRefresh
	}: Props = $props();

	let isRefreshing = $state(false);

	function handleRefreshClick() {
		if (!onRefresh) return;
		isRefreshing = true;
		onRefresh();
		setTimeout(() => (isRefreshing = false), 600);
	}
</script>

<header class="w-full bg-white border-b border-[#EFEFE9] h-14 flex items-center justify-between px-4 sm:px-6 z-20 select-none shrink-0 gap-3">
	<!-- Desktop Left: Breadcrumb & Quick Search Trigger -->
	<div class="hidden md:flex items-center gap-3 min-w-0">
		<span class="font-inter text-[13px] text-[#3D4440] font-medium truncate">
			{breadcrumb}
		</span>

		{#if onOpenSearch}
			<button
				type="button"
				onclick={onOpenSearch}
				title="Cari menu atau data (Ctrl+K)"
				class="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#FAF9F6] hover:bg-[#F1F1EB] border border-[#E5E5DF] text-xs font-inter text-[#78807A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
			>
				<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<circle cx="11" cy="11" r="8" />
					<line x1="21" y1="21" x2="16.65" y2="16.65" />
				</svg>
				<span class={isCopilotOpen ? 'hidden' : 'hidden lg:inline'}>Cari menu atau data...</span>
				<span class="px-1.5 py-0.5 rounded bg-white border border-[#E5E5DF] text-[10px] font-mono text-[#6B726D] shrink-0">
					Ctrl K
				</span>
			</button>
		{/if}
	</div>

	<!-- Mobile Header -->
	<div class="flex md:hidden items-center justify-between w-full gap-2">
		<a href="/dashboard" class="flex items-center shrink-0">
			<MeseidBrandLogo class="h-7 w-auto" />
		</a>

		<div class="flex items-center gap-1.5">
			{#if onToggleCopilot}
				<button
					type="button"
					onclick={onToggleCopilot}
					title={isPro ? 'Buka Mesi · Asisten AI' : 'Mesi · Asisten AI (Khusus Paket Pro)'}
					aria-label="Buka Asisten AI"
					class="p-1.5 rounded-xl border transition-colors cursor-pointer {isCopilotOpen
						? 'bg-[#1D5E37] border-[#1D5E37] text-white'
						: 'border-[#E5E5DF] bg-[#FAF9F6] text-[#1D5E37]'}"
				>
					<img
						src={isPro ? '/img/copilot/mesi-idle.gif?v=2' : '/img/copilot/mesi-sleepy.gif?v=2'}
						alt="Mesi AI"
						class="w-5 h-5 rounded-full bg-white object-contain"
					/>
				</button>
			{/if}
			{#if onRefresh}
				<button
					type="button"
					onclick={handleRefreshClick}
					title="Perbarui data"
					aria-label="Perbarui data"
					class="p-2 rounded-xl border border-[#E5E5DF] bg-white text-[#525A55] cursor-pointer"
				>
					<svg class="w-4 h-4 {isRefreshing ? 'animate-spin text-[#1D5E37]' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M21 12a9 9 0 1 1-2.64-6.36" />
						<polyline points="21 3 21 9 15 9" />
					</svg>
				</button>
			{/if}
			<button
				type="button"
				onclick={onToggleSidebar}
				class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#E5E5DF] bg-[#FAF9F6] text-xs font-inter font-medium text-[#1F2421] cursor-pointer"
				aria-label="Buka menu navigasi"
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
			onclick={onHelpClick}
			class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#FAF9F6] border border-[#E5E5DF] text-xs font-inter font-medium text-[#3D4440] transition-colors cursor-pointer"
		>
			<svg class="w-3.5 h-3.5 text-[#6B726D]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<circle cx="12" cy="12" r="10" />
				<path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
				<line x1="12" y1="17" x2="12.01" y2="17" />
			</svg>
			<span>Bantuan</span>
		</button>

		{#if onRefresh}
			<button
				type="button"
				onclick={handleRefreshClick}
				title="Perbarui data dashboard"
				aria-label="Perbarui data dashboard"
				class="w-8 h-8 rounded-xl bg-white hover:bg-[#FAF9F6] border border-[#E5E5DF] text-[#525A55] hover:text-[#1D5E37] flex items-center justify-center transition-colors cursor-pointer"
			>
				<svg class="w-3.5 h-3.5 {isRefreshing ? 'animate-spin text-[#1D5E37]' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M21 12a9 9 0 1 1-2.64-6.36" />
					<polyline points="21 3 21 9 15 9" />
				</svg>
			</button>
		{/if}

		{#if onToggleCopilot}
			<button
				type="button"
				onclick={onToggleCopilot}
				title={isPro ? 'Buka Mesi · Asisten AI (Ctrl+J)' : 'Mesi · Asisten AI (Khusus Paket Pro)'}
				class="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-xl border text-xs font-inter font-medium transition-colors cursor-pointer {isCopilotOpen
					? 'bg-[#1D5E37] border-[#1D5E37] text-white'
					: 'bg-[#EAEFE9] hover:bg-[#DCE7DC] border-[#D1E0D3] text-[#1D5E37]'}"
			>
				<img
					src={isPro ? '/img/copilot/mesi-idle.gif?v=2' : '/img/copilot/mesi-sleepy.gif?v=2'}
					alt="Mesi AI"
					class="mesi-mascot-frame w-5 h-5 rounded-full bg-white object-contain"
				/>
				<span class="whitespace-nowrap">Tanya Mesi</span>
			</button>
		{/if}

		{#if dateText}
			<span class="{isCopilotOpen ? 'hidden' : 'hidden xl:inline-block'} pl-2 border-l border-[#EAEAE4] font-inter text-xs text-[#78807A] whitespace-nowrap">
				{dateText}
			</span>
		{/if}
	</div>
</header>
