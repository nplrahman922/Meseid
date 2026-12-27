<script lang="ts">
	interface Props {
		businessName?: string;
		role?: string;
		dateText?: string;
		connectionSummary?: string;
	}

	let {
		businessName = 'Bisnis Saya',
		role = 'Owner',
		dateText = '',
		connectionSummary = ''
	}: Props = $props();
</script>

<header class="w-full space-y-4">
	<!-- Title & Subtitles -->
	<div class="space-y-1">
		<h1 class="text-2xl sm:text-3xl font-inter font-normal text-[#1F2421] tabular-nums tracking-wide">
			Kanal &amp; Integrasi
		</h1>
		<p class="text-sm font-inter text-[#4B5563]">
			Satu usaha, semua percakapan dan dokumen terhubung.
		</p>
	</div>

	<!-- Slider / Progress Line Decoration -->
	<div class="w-full h-px bg-[#EFEFE9]"></div>

	<!-- Health Connection Status Banner -->
	<div
		class="w-full flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#EAEFE9] border border-[#D1E0D3] text-[#1D5E37] text-xs sm:text-sm font-inter font-medium transition-all"
	>
		<svg class="w-4 h-4 shrink-0 text-[#1D5E37]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
			<polyline points="22 4 12 14.01 9 11.01" />
		</svg>
		<div class="flex-1 leading-relaxed">
			<span class="font-bold">Kesehatan koneksi baik</span>
			<span class="mx-1">·</span>
			<span class="font-normal">{connectionSummary}</span>
		</div>
	</div>
</header>
