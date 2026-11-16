<script lang="ts">
	interface Props {
		isActive?: boolean;
	}

	let { isActive = true }: Props = $props();

	const steps = [
		'Masuk dengan akun Google Anda',
		'Lengkapi profil dan kategori bisnis Anda',
		'Tautkan nomor WhatsApp pribadi ke akun pemilik',
		'Hubungkan bot WhatsApp atau Telegram toko Anda',
		'Pilih folder Google Drive dan kalender di dashboard',
		'Atur gaya bicara asisten dan lengkapi basis pengetahuan bisnis'
	];
</script>

<section class="w-full max-w-6xl mx-auto px-6 py-6 md:py-10">
	<div class="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-start">
		<!-- Left: 6 Numbered Steps with Cascade Intro/Outro -->
		<div class="lg:col-span-7 order-2 lg:order-1 space-y-3.5">
			{#each steps as step, index}
				<div
					class="flex items-baseline gap-3 transition-all duration-700 ease-out {isActive
						? 'opacity-100 translate-x-0'
						: 'opacity-0 -translate-x-6'}"
					style="transition-delay: {index * 70}ms;"
				>
					<span class="font-intel font-normal text-[#1dd205] text-base sm:text-lg min-w-[24px]">
						{index + 1}.
					</span>
					<span class="font-intel font-normal text-neutral-800 text-sm sm:text-base leading-relaxed">
						{step}
					</span>
				</div>
			{/each}
		</div>

		<!-- Right: Quick Setup Heading with Intro/Outro -->
		<div
			class="lg:col-span-5 order-1 lg:order-2 flex flex-col items-start lg:items-end text-left lg:text-right space-y-1 transition-all duration-700 ease-out {isActive
				? 'opacity-100 translate-x-0'
				: 'opacity-0 translate-x-6'}"
		>
			<h2 class="text-3xl sm:text-4xl lg:text-5xl font-intel text-neutral-900 tracking-tight">
				Pengaturan Cepat
			</h2>
			<p class="font-intel font-light text-sm sm:text-base text-neutral-600">
				Ikuti Urutan Berikut
			</p>
		</div>
	</div>
</section>
