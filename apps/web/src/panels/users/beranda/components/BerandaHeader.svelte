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
			<h1 class="text-xl sm:text-2xl font-inter font-semibold text-[#1F2421] tabular-nums tracking-tight">
				{getGreeting()}, {businessName}
			</h1>
			<p class="text-[13px] font-inter text-[#6B726D]">
				Ringkasan operasional bot, prospek, jadwal, dan keuangan usaha Anda.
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
					class="p-2 text-[#525A55] bg-[#FAF9F6] border border-[#E5E5DF] rounded-xl hover:bg-[#F1F1EB] hover:text-[#1F2421] transition-colors cursor-pointer disabled:opacity-50"
				>
					<svg class="w-4 h-4 {loading ? 'animate-spin text-[#1D5E37]' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M21 12a9 9 0 1 1-2.64-6.36" />
						<polyline points="21 3 21 9 15 9" />
					</svg>
				</button>
			{/if}
			{#if onOpenFinance}
				<button
					type="button"
					onclick={onOpenFinance}
					class="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-inter font-medium text-[#1F2421] bg-[#FAF9F6] border border-[#E5E5DF] rounded-xl hover:bg-[#F1F1EB] transition-colors cursor-pointer"
				>
					<svg class="w-3.5 h-3.5 text-[#1D5E37]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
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
					class="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-inter font-medium text-white bg-[#1D5E37] rounded-xl hover:bg-[#164A2B] transition-colors cursor-pointer"
				>
					<span>Kelola Kanal</span>
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<line x1="5" y1="12" x2="19" y2="12" />
						<polyline points="12 5 19 12 12 19" />
					</svg>
				</button>
			{/if}
		</div>
	</div>

	<div class="w-full h-px bg-[#EFEFE9]"></div>
</header>
