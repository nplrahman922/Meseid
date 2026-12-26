<script lang="ts">
	interface Props {
		breadcrumb?: string;
		dateText?: string;
		isPro?: boolean;
		isCopilotOpen?: boolean;
		onToggleSidebar?: () => void;
		onToggleCopilot?: () => void;
		onHelpClick?: () => void;
		onRefresh?: () => void;
	}

	let {
		breadcrumb = 'Owner · Beranda',
		dateText = 'Jumat, 16 Okt 2026 · WIB',
		isPro = false,
		isCopilotOpen = false,
		onToggleSidebar,
		onToggleCopilot,
		onHelpClick,
		onRefresh
	}: Props = $props();

	let isRefreshing = $state(false);

	function handleRefreshClick() {
		if (!onRefresh) return;
		isRefreshing = true;
		onRefresh();
		setTimeout(() => {
			isRefreshing = false;
		}, 600);
	}
</script>

<header class="w-full bg-white border-b border-[#E5E7EB] h-16 flex items-center justify-between px-4 sm:px-6 md:px-8 z-20 select-none">
	<!-- Desktop View: Breadcrumb on the left -->
	<div class="hidden md:flex items-center gap-8">
		<span class="font-inter text-sm text-[#111111] font-medium">
			{breadcrumb}
		</span>

		<button
			type="button"
			onclick={onHelpClick}
			class="inline-flex items-center gap-1.5 font-inter text-sm text-[#4B5563] hover:text-[#0E6B2B] transition-colors cursor-pointer focus:outline-hidden"
		>
			<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<circle cx="12" cy="12" r="10" />
				<path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
				<line x1="12" y1="17" x2="12.01" y2="17" />
			</svg>
			<span>Bantuan</span>
		</button>
	</div>

	<!-- Mobile View: Logo on left, Help & Menu buttons on right -->
	<div class="flex md:hidden items-center justify-between w-full">
		<a href="/dashboard" class="flex items-center">
			<img
				src="/panel/logo_horizontal.svg"
				alt="Meseid"
				class="h-8 w-auto object-contain"
			/>
		</a>

		<div class="flex items-center gap-2">
			{#if onToggleCopilot}
				<button
					type="button"
					onclick={onToggleCopilot}
					title={isPro ? 'Buka Mesi · Asisten AI' : 'Mesi · Asisten AI (Khusus Paket Pro)'}
					aria-label="Buka Asisten AI"
					class="p-1.5 rounded-lg border transition-colors cursor-pointer {isCopilotOpen
						? 'bg-[#0E6B2B] border-[#0E6B2B] text-white'
						: 'border-[#BBF7D0] bg-[#F0FDF4] text-[#0E6B2B] hover:bg-[#DCFCE7]'}"
				>
					<img
						src={isPro ? '/img/copilot/mesi-idle.gif?v=2' : '/img/copilot/mesi-sleepy.gif?v=2'}
						alt="Mesi AI"
						class="w-5 h-5 rounded-full bg-white object-contain border border-[#BBF7D0]"
					/>
				</button>
			{/if}
			{#if onRefresh}
				<button
					type="button"
					onclick={handleRefreshClick}
					title="Perbarui data dashboard"
					aria-label="Perbarui data dashboard"
					class="p-2 rounded-lg border border-[#E5E7EB] text-[#4B5563] hover:text-[#0E6B2B] hover:bg-[#FAFAFA] transition-colors cursor-pointer"
				>
					<svg class="w-4 h-4 {isRefreshing ? 'animate-spin text-[#0E6B2B]' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M21 12a9 9 0 1 1-2.64-6.36" />
						<polyline points="21 3 21 9 15 9" />
					</svg>
				</button>
			{/if}
			<button
				type="button"
				onclick={onHelpClick}
				title="Pusat Bantuan"
				aria-label="Pusat Bantuan"
				class="p-2 rounded-lg border border-[#E5E7EB] text-[#4B5563] hover:text-[#0E6B2B] hover:bg-[#FAFAFA] transition-colors cursor-pointer"
			>
				<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<circle cx="12" cy="12" r="10" />
					<path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
					<line x1="12" y1="17" x2="12.01" y2="17" />
				</svg>
			</button>
			<button
				type="button"
				onclick={onToggleSidebar}
				class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-sm font-inter text-[#111111] hover:bg-[#FAFAFA] active:bg-[#F3F4F6] transition-colors cursor-pointer focus:outline-hidden"
				aria-label="Toggle navigation menu"
			>
				<svg class="w-4 h-4 text-[#111111] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
					<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
				</svg>
				<span>Menu</span>
			</button>
		</div>
	</div>

	<!-- Desktop View Right: Refresh Action, Copilot Button & Green Date Stamp -->
	<div class="hidden md:flex items-center gap-3">
		{#if onRefresh}
			<button
				type="button"
				onclick={handleRefreshClick}
				title="Segarkan seluruh data dashboard"
				aria-label="Perbarui data dashboard"
				class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] text-xs font-inter font-medium text-[#4B5563] hover:text-[#0E6B2B] hover:border-[#C6F0C2] hover:bg-[#F0FDF4] transition-colors cursor-pointer focus:outline-hidden"
			>
				<svg class="w-3.5 h-3.5 shrink-0 {isRefreshing ? 'animate-spin text-[#0E6B2B]' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M21 12a9 9 0 1 1-2.64-6.36" />
					<polyline points="21 3 21 9 15 9" />
				</svg>
				<span>Perbarui</span>
			</button>
		{/if}
		{#if onToggleCopilot}
			<button
				type="button"
				onclick={onToggleCopilot}
				title={isPro ? 'Buka Mesi · Asisten AI (Ctrl+J)' : 'Mesi · Asisten AI tersedia khusus Paket Pro'}
				aria-label="Buka Asisten AI"
				class="inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-full border text-xs font-inter font-semibold transition-colors cursor-pointer focus:outline-hidden {isCopilotOpen
					? 'bg-[#0E6B2B] border-[#0E6B2B] text-white shadow-xs'
					: 'bg-[#F0FDF4] border-[#BBF7D0] text-[#0E6B2B] hover:bg-[#0E6B2B] hover:text-white'}"
			>
				<img
					src={isPro ? '/img/copilot/mesi-idle.gif?v=2' : '/img/copilot/mesi-sleepy.gif?v=2'}
					alt="Mesi AI"
					class="w-5 h-5 rounded-full bg-white object-contain border border-[#BBF7D0] shrink-0"
				/>
				<span>Mesi AI</span>
				{#if !isPro}
					<span class="px-1.5 py-0.2 rounded-full bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] text-[10px] font-bold">PRO</span>
				{/if}
			</button>
		{/if}
		<span class="font-inter text-sm font-medium text-[#0E6B2B]">
			{dateText}
		</span>
	</div>
</header>
