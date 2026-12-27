<script lang="ts">
	interface Props {
		businessName?: string;
		role?: string;
		dateText?: string;
	}

	let {
		businessName = 'Bisnis Saya',
		role = 'Owner',
		dateText = ''
	}: Props = $props();
</script>

<header class="w-full space-y-4">
	<!-- Title & Subtitles -->
	<div class="space-y-1">
		<h1 class="text-2xl sm:text-3xl font-inter font-normal text-[#1F2421] tabular-nums tracking-wide">
			Dokumen & Laporan
		</h1>
		<p class="text-sm font-inter text-[#4B5563]">
			Laporan tersimpan rapi, versi lama tetap mudah ditemukan.
		</p>
	</div>

	<!-- Slider / Progress Line Decoration -->
	<div class="w-full h-px bg-[#EFEFE9]"></div>
</header>
