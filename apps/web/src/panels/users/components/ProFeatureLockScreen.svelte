<script lang="ts">
	interface Props {
		feature: 'keuangan' | 'dokumen' | 'prospek';
		onUpgrade?: () => void;
		onBack?: () => void;
	}

	let { feature, onUpgrade, onBack }: Props = $props();

	let featureTitle = $derived(
		feature === 'keuangan'
			? 'Keuangan & Pembukuan'
			: feature === 'prospek'
				? 'Prospek & Follow-Up AI'
				: 'Dokumen & Laporan'
	);

	const proBenefits = $derived(
		feature === 'prospek'
			? [
					'Deteksi otomatis pelanggan potensial yang berhenti di tengah percakapan berbasis konteks Knowledge Base bisnis Anda.',
					'Persetujuan owner 1-klik via WhatsApp, Telegram, atau Dashboard sebelum pesan follow-up dikirim.',
					'Penjadwalan cerdas (3 hari, 1 minggu, 1 bulan) lengkap dengan pembatalan otomatis saat pelanggan membalas lebih dulu.',
					'Proteksi Anti-Spam WhatsApp otomatis: hanya di jam operasional, jeda acak natural, dan khusus chat pribadi.'
				]
			: [
					'Pencatatan jurnal otomatis, buku kas, utang-piutang, aset tetap, dan kalkulasi pajak UMKM.',
					'Ekspor laporan Laba Rugi, Neraca, dan Buku Kas resmi dalam format PDF & Excel (15 tab).',
					'Sinkronisasi Workspace Google Drive & Google Sheets serta generator Invoice, Penawaran, dan Kwitansi.',
					'Pembukuan langsung via chat WhatsApp dan Telegram oleh Asisten AI.'
				]
	);
</script>

<section class="w-full max-w-3xl mx-auto py-8 sm:py-12">
	<div class="bg-white border border-[#E5E5DF] rounded-2xl p-6 sm:p-10 shadow-xs space-y-6">
		<div class="flex flex-col sm:flex-row sm:items-center gap-4">
			<div class="w-14 h-14 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] flex items-center justify-center shrink-0">
				<svg
					class="w-7 h-7 text-[#D97706]"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path d="M2 18h20" />
					<path d="M4 15l2-9 6 4 6-4 2 9H4z" />
				</svg>
			</div>
			<div class="space-y-1.5">
				<div class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] text-xs font-inter font-semibold">
					<svg
						class="w-3.5 h-3.5"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
					>
						<rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
						<path d="M7 11V7a5 5 0 0 1 10 0v4" />
					</svg>
					<span>Khusus Paket Pro</span>
				</div>
				<h1 class="text-xl sm:text-2xl font-inter font-semibold text-[#1F2421] tabular-nums">
					{featureTitle} Terkunci
				</h1>
			</div>
		</div>

		{#if feature === 'prospek'}
			<p class="text-sm font-inter text-[#4B5563] leading-relaxed">
				Fitur <strong>Prospek &amp; Follow-Up AI</strong> hanya tersedia untuk akun <strong>Paket Pro</strong>.
				AI membantu mendeteksi pelanggan potensial yang berhenti di tengah jalan, menyiapkan draf pesan tindak lanjut,
				dan hanya mengirimkannya setelah mendapat persetujuan Anda.
			</p>
		{:else}
			<p class="text-sm font-inter text-[#4B5563] leading-relaxed">
				Halaman <strong>Keuangan</strong> dan <strong>Dokumen</strong> adalah satu paket fitur terpadu yang
				hanya tersedia untuk akun <strong>Paket Pro</strong>. Akun Gratis tidak dapat mengakses maupun
				menggunakan fitur pembukuan dan dokumen bisnis sebelum melakukan upgrade langganan.
			</p>
		{/if}

		<div class="rounded-xl bg-[#FAF9F6] border border-[#E5E5DF] p-4 sm:p-5 space-y-3">
			<div class="text-xs font-inter font-semibold uppercase tracking-wide text-[#6B726D]">
				Yang Anda Dapatkan di Paket Pro
			</div>
			<ul class="space-y-2.5">
				{#each proBenefits as benefit}
					<li class="flex items-start gap-2.5 text-sm font-inter text-[#374151]">
						<svg
							class="w-4 h-4 text-[#1D5E37] mt-0.5 shrink-0"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
						>
							<polyline points="20 6 9 17 4 12" />
						</svg>
						<span>{benefit}</span>
					</li>
				{/each}
			</ul>
		</div>

		<div class="flex flex-wrap items-center gap-3 pt-1">
			<button
				type="button"
				onclick={onUpgrade}
				class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1D5E37] hover:bg-[#164A2B] text-white text-sm font-inter font-semibold transition-colors cursor-pointer"
			>
				<svg
					class="w-4 h-4"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path d="M2 18h20" />
					<path d="M4 15l2-9 6 4 6-4 2 9H4z" />
				</svg>
				<span>Upgrade ke Paket Pro</span>
			</button>

			{#if onBack}
				<button
					type="button"
					onclick={onBack}
					class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#D1D5DB] hover:bg-[#F3F3EE] text-[#374151] text-sm font-inter font-medium transition-colors cursor-pointer"
				>
					<svg
						class="w-4 h-4"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
					>
						<line x1="19" y1="12" x2="5" y2="12" />
						<polyline points="12 19 5 12 12 5" />
					</svg>
					<span>Kembali ke Beranda</span>
				</button>
			{/if}
		</div>
	</div>
</section>
