<script lang="ts">
	interface Props {
		businessName?: string;
		role?: string;
		dateText?: string;
	}

	let {
		businessName = 'Meseid Store',
		role = 'Owner',
		dateText = ''
	}: Props = $props();

	let formattedDate = $derived(
		dateText ||
			new Date().toLocaleDateString('id-ID', {
				day: 'numeric',
				month: 'long',
				year: 'numeric'
			})
	);
</script>

<header class="w-full space-y-4">
	<!-- Title & Subtitles -->
	<div class="space-y-1">
		<h1 class="text-2xl sm:text-3xl font-inter font-normal text-[#1F2421] tabular-nums tracking-wide">
			Knowledge Base
		</h1>
		<p class="text-sm font-inter text-[#4B5563]">
			Info usaha yang boleh dipakai bot untuk menjawab pembeli dan melayani operasional.
		</p>
	</div>

	<!-- Slider / Progress Line Decoration -->
	<div class="w-full h-px bg-[#EFEFE9]"></div>
</header>
