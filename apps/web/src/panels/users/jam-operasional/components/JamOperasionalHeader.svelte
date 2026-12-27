<script lang="ts">
	import { getTimezoneCode } from '../../../../lib/dateTime';

	interface Props {
		businessName?: string;
		userName?: string;
		role?: string;
		dateText?: string;
		timezone?: string;
	}

	let {
		businessName = 'Bisnis Saya',
		userName = 'Pemilik Usaha',
		role = 'Owner',
		dateText = '',
		timezone = 'Asia/Jakarta'
	}: Props = $props();

	let tzCode = $derived(getTimezoneCode(timezone));
</script>

<header class="w-full space-y-4">
	<!-- Title & Subtitles -->
	<div class="space-y-1">
		<h1 class="text-2xl sm:text-3xl font-inter font-normal text-[#1F2421] tabular-nums tracking-wide">
			Jam Operasional
		</h1>
		<p class="text-sm font-inter text-[#4B5563]">
			Jam warung yang jelas, agar pelanggan tahu kapan dilayani.
		</p>
	</div>

	<!-- Slider / Progress Line Decoration -->
	<div class="w-full h-px bg-[#EFEFE9]"></div>

	<!-- Timezone & Bot Policy Banner -->
	<div
		class="w-full px-4 py-3 rounded-xl bg-[#EAEFE9] border border-[#D1E0D3] text-[#1D5E37] text-xs sm:text-sm font-inter leading-relaxed"
	>
		Zona waktu: <span class="font-medium">{timezone} ({tzCode})</span> · Bot menjawab info dasar 24 jam. Pelayanan {userName} tetap mengikuti jam buka warung.
	</div>
</header>
