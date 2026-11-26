<script lang="ts">
	interface Props {
		businessName?: string;
		userName?: string;
		role?: string;
		dateText?: string;
		loading?: boolean;
		onOpenFinance?: () => void;
		onOpenKanal?: () => void;
		onRefresh?: () => void;
	}

	let {
		businessName = 'Bisnis Saya',
		userName = 'Owner',
		role = 'Owner',
		dateText = '',
		loading = false,
		onOpenFinance,
		onOpenKanal,
		onRefresh
	}: Props = $props();

	function getGreeting(): string {
		const hour = new Date().getHours();
		if (hour >= 4 && hour < 11) return 'Selamat pagi';
		if (hour >= 11 && hour < 15) return 'Selamat siang';
		if (hour >= 15 && hour < 18) return 'Selamat sore';
		return 'Selamat malam';
	}
</script>

<header class="w-full space-y-4">
	<div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
		<div class="space-y-1">
			<h1 class="text-2xl sm:text-3xl font-intel font-normal text-[#111111] tracking-wide">
				Beranda
			</h1>
			<p class="text-sm font-inter text-[#4B5563]">
				{getGreeting()}, {userName}. Ringkasan operasional usaha Anda hari ini.
			</p>
		</div>

		<div class="flex flex-wrap items-center gap-2 shrink-0">
			{#if onRefresh}
				<button
					type="button"
					disabled={loading}
					onclick={onRefresh}
					title="Muat ulang data"
					aria-label="Muat ulang data"
					class="p-2 text-[#4B5563] bg-white border border-[#E5E7EB] rounded-xl hover:bg-[#F9FAFB] hover:text-[#111111] transition-colors cursor-pointer disabled:opacity-50"
				>
					<svg class="w-4 h-4 {loading ? 'animate-spin text-[#0E6B2B]' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M21 12a9 9 0 1 1-2.64-6.36" />
						<polyline points="21 3 21 9 15 9" />
					</svg>
				</button>
			{/if}
			{#if onOpenFinance}
				<button
					type="button"
					onclick={onOpenFinance}
					class="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-intel font-medium text-[#111111] bg-white border border-[#E5E7EB] rounded-xl hover:bg-[#F3F4F6] transition-colors cursor-pointer"
				>
					<svg class="w-3.5 h-3.5 text-[#0E6B2B]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<line x1="12" y1="5" x2="12" y2="19" />
						<line x1="5" y1="12" x2="19" y2="12" />
					</svg>
					<span>Catat Keuangan</span>
				</button>
			{/if}
			{#if onOpenKanal}
				<button
					type="button"
					onclick={onOpenKanal}
					class="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-intel font-medium text-white bg-[#0E6B2B] rounded-xl hover:bg-[#0b5823] transition-colors cursor-pointer"
				>
					<span>Kelola Kanal</span>
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<line x1="5" y1="12" x2="19" y2="12" />
						<polyline points="12 5 19 12 12 19" />
					</svg>
				</button>
			{/if}
		</div>
	</div>

	<div class="w-full flex items-center py-1">
		<div class="relative w-full flex items-center">
			<div class="w-2.5 h-2.5 rounded-full border-2 border-[#1ED10E] bg-white shrink-0"></div>
			<div class="flex-1 h-[1.5px] bg-[#1ED10E]/60"></div>
			<div class="w-2.5 h-2.5 rounded-full border-2 border-[#1ED10E] bg-white shrink-0"></div>
		</div>
	</div>
</header>
