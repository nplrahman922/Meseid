<script lang="ts">
	interface HelpTopic {
		id: string;
		question: string;
		summary: string;
		steps: string[];
		targetTab?: string;
		targetLabel?: string;
	}

	interface Props {
		isOpen?: boolean;
		onClose?: () => void;
		onNavigateTab?: (tabId: string) => void;
	}

	let { isOpen = false, onClose, onNavigateTab }: Props = $props();

	const SUPPORT_TELEGRAM_HANDLE = '@Meseid_ID_bot';
	const SUPPORT_TELEGRAM_URL = 'https://t.me/Meseid_ID_bot';
	const SUPPORT_EMAIL = 'idmeseid@gmail.com';

	const HELP_TOPICS: HelpTopic[] = [
		{
			id: 'setup-awal',
			question: 'Bagaimana cara daftar & memulai konfigurasi awal?',
			summary: 'Akun baru diarahkan ke panduan ringkas 5 langkah agar bot siap melayani pelanggan.',
			steps: [
				'Lengkapi nama usaha, kategori, dan zona waktu pada menu Pengaturan atau halaman Overview.',
				'Hubungkan minimal 1 kanal aktif (WhatsApp atau Bot Telegram) di menu Kanal.',
				'Isi minimal 3–5 topik penting (produk, harga, alamat, cara pesan) di Knowledge Base.'
			],
			targetTab: 'pengaturan',
			targetLabel: 'Buka Pengaturan'
		},
		{
			id: 'hubungkan-kanal',
			question: 'Bagaimana cara menyambungkan WhatsApp & Token Bot Telegram?',
			summary: 'Satu nomor WA / satu bot Telegram hanya bisa terhubung ke satu akun usaha.',
			steps: [
				'WhatsApp: buka menu Kanal, klik Hubungkan WhatsApp lalu pindai kode QR melalui Perangkat Tertaut di ponsel Anda.',
				'Telegram: buat bot baru melalui @BotFather (/newbot), salin Kode Token Bot berformat <angka>:<kode>, lalu klik Tautkan bot di kartu Telegram.',
				'Aktifkan akses Asisten Pribadi Owner lewat tombol Tautkan via /otp agar Anda bisa mencatat keuangan langsung dari chat.'
			],
			targetTab: 'kanal',
			targetLabel: 'Buka Kanal & Integrasi'
		},
		{
			id: 'isi-kb',
			question: 'Bagaimana cara mengisi Knowledge Base agar jawaban bot akurat?',
			summary: 'Bot hanya menjawab berdasarkan informasi yang Anda simpan di Knowledge Base.',
			steps: [
				'Masuk ke menu Knowledge Base lalu klik Tambah Entri (atau Impor CSV untuk banyak item sekaligus).',
				'Tulis judul pertanyaan yang jelas, pilih kategori (Produk/Harga, FAQ, Lokasi), dan tulis jawaban singkat namun lengkap.',
				'Anda bisa melampirkan foto produk/menu pada entri KB dan memeriksa tab Pertanyaan Belum Terjawab untuk melengkapi informasi yang sering ditanyakan pembeli.'
			],
			targetTab: 'knowledge-base',
			targetLabel: 'Buka Knowledge Base'
		},
		{
			id: 'persona-bot',
			question: 'Bagaimana cara mengatur Persona Bot & memilih model AI?',
			summary: 'Sesuaikan gaya bahasa bot agar terasa natural seperti admin usaha Anda sendiri.',
			steps: [
				'Buka menu Persona Bot, atur nama asisten, sapaan, dan gaya bahasa (santai, ramah, atau formal).',
				'Bedakan peran AI Admin Toko (untuk pelanggan) dan AI Asisten Pribadi (khusus Owner).',
				'Pilih model AI gratis untuk operasional harian, atau model Pro untuk membaca foto struk, pesan suara, dan tugas lanjutan.'
			],
			targetTab: 'persona-bot',
			targetLabel: 'Buka Persona Bot'
		},
		{
			id: 'keuangan-laporan',
			question: 'Bagaimana cara mencatat keuangan & mengekspor laporan?',
			summary: 'Catat pemasukan/pengeluaran langsung lewat chat Asisten atau tabel Jurnal Umum.',
			steps: [
				'Kirim catatan transaksi (atau foto struk untuk paket Pro) ke bot dari akun Owner yang sudah terverifikasi.',
				'Periksa saldo kas, jurnal umum, serta utang/piutang secara real-time di menu Keuangan.',
				'Untuk mengunduh PDF atau Excel, buka menu Dokumen, pilih rentang tanggal, lalu klik Buat & Unduh.'
			],
			targetTab: 'keuangan',
			targetLabel: 'Buka Keuangan'
		},
		{
			id: 'jadwal-antrean',
			question: 'Bagaimana cara mengelola Jadwal & Antrean Permohonan?',
			summary: 'Semua permohonan reservasi dari chat masuk ke tab Perlu Ditinjau tanpa menumpuk.',
			steps: [
				'Hubungkan Google Calendar di menu Jadwal → Pengaturan agar jadwal sinkron dua arah.',
				'Setujui, tolak, atau usulkan waktu lain pada tab Perlu Ditinjau; pesanan yang disetujui otomatis masuk ke kalender.',
				'Gunakan tombol Bersihkan selesai & lewat untuk merapikan riwayat antrean tanpa menghapus jadwal resmi di kalender.'
			],
			targetTab: 'jadwal',
			targetLabel: 'Buka Jadwal'
		}
	];

	let searchQuery = $state('');
	let selectedTopicId = $state<string>(HELP_TOPICS[0].id);

	let filteredTopics = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		if (!q) return HELP_TOPICS;
		return HELP_TOPICS.filter(
			(t) =>
				t.question.toLowerCase().includes(q) ||
				t.summary.toLowerCase().includes(q) ||
				t.steps.some((s) => s.toLowerCase().includes(q))
		);
	});

	let activeTopic = $derived(
		filteredTopics.find((t) => t.id === selectedTopicId) || filteredTopics[0] || null
	);

	function jumpToTab(tabId?: string) {
		if (!tabId) return;
		onNavigateTab?.(tabId);
		onClose?.();
	}
</script>

{#if isOpen}
	<div class="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
		<button
			type="button"
			class="fixed inset-0 w-full h-full bg-transparent border-0 cursor-default"
			onclick={onClose}
			aria-label="Tutup pusat bantuan"
		></button>

		<div
			class="relative z-10 w-full max-w-3xl bg-white rounded-2xl border border-[#E5E5DF] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
			role="dialog"
			aria-modal="true"
			aria-labelledby="help-center-title"
		>
			<!-- Modal Header -->
			<div class="px-5 sm:px-6 py-4 border-b border-[#E5E5DF] flex items-center justify-between gap-3 bg-[#FAF9F6]">
				<div class="flex items-center gap-2.5">
					<div class="w-9 h-9 rounded-xl bg-[#EAEFE9] border border-[#D1E0D3] text-[#1D5E37] flex items-center justify-center shrink-0">
						<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<circle cx="12" cy="12" r="10" />
							<path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
							<line x1="12" y1="17" x2="12.01" y2="17" />
						</svg>
					</div>
					<div>
						<h2 id="help-center-title" class="text-base font-inter font-semibold text-[#1F2421]">
							Pusat Bantuan Meseid
						</h2>
						<p class="text-xs font-inter text-[#6B726D]">
							Pilih topik panduan cepat atau chat langsung ke Bot Telegram resmi Meseid.
						</p>
					</div>
				</div>
				<button
					type="button"
					onclick={onClose}
					class="p-1.5 rounded-lg text-[#6B726D] hover:text-[#1F2421] hover:bg-gray-100 transition-colors cursor-pointer"
					aria-label="Tutup bantuan"
				>
					<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<line x1="18" y1="6" x2="6" y2="18" />
						<line x1="6" y1="6" x2="18" y2="18" />
					</svg>
				</button>
			</div>

			<!-- Body: 2 Columns on Desktop -->
			<div class="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
				<!-- Search Input -->
				<div class="relative">
					<svg class="w-4 h-4 text-[#8A918C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<circle cx="11" cy="11" r="8" />
						<line x1="21" y1="21" x2="16.65" y2="16.65" />
					</svg>
					<input
						type="text"
						bind:value={searchQuery}
						placeholder="Cari bantuan (misal: Telegram, Knowledge Base, Persona, Laporan)..."
						class="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm font-inter bg-white border border-[#E5E5DF] rounded-xl focus:outline-none focus:ring-1 focus:ring-[#1D5E37]"
					/>
				</div>

				<div class="grid grid-cols-1 md:grid-cols-5 gap-4">
					<!-- Topic List -->
					<div class="md:col-span-2 space-y-1.5">
						{#if filteredTopics.length === 0}
							<p class="text-xs text-[#6B726D] p-3 bg-[#FAF9F6] rounded-xl border border-[#E5E5DF]">
								Topik tidak ditemukan. Coba hubungi Bot Telegram Meseid di bawah.
							</p>
						{:else}
							{#each filteredTopics as topic (topic.id)}
								<button
									type="button"
									onclick={() => (selectedTopicId = topic.id)}
									class="w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-inter transition-colors cursor-pointer border {activeTopic?.id === topic.id
										? 'bg-[#EAEFE9] border-[#D1E0D3] text-[#1D5E37] font-semibold'
										: 'bg-white border-[#E5E5DF] text-[#374151] hover:bg-[#FAF9F6]'}"
								>
									{topic.question}
								</button>
							{/each}
						{/if}
					</div>

					<!-- Interactive Answer Panel -->
					<div class="md:col-span-3">
						{#if activeTopic}
							<div class="rounded-2xl border border-[#E5E5DF] bg-[#FAF9F6] p-4 sm:p-5 space-y-3.5 h-full flex flex-col justify-between">
								<div class="space-y-3">
									<div class="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#1D5E37] bg-white border border-[#D1E0D3] px-2.5 py-0.5 rounded-full">
										<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
											<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
										</svg>
										<span>Panduan Asisten Meseid</span>
									</div>
									<h3 class="text-sm font-semibold text-[#1F2421] leading-snug">
										{activeTopic.question}
									</h3>
									<p class="text-xs text-[#4B5563] leading-relaxed">
										{activeTopic.summary}
									</p>
									<ol class="space-y-2 text-xs text-[#374151] list-decimal list-inside leading-relaxed">
										{#each activeTopic.steps as step}
											<li>{step}</li>
										{/each}
									</ol>
								</div>

								{#if activeTopic.targetTab && onNavigateTab}
									<div class="pt-3 border-t border-[#E5E5DF]">
										<button
											type="button"
											onclick={() => jumpToTab(activeTopic?.targetTab)}
											class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#111111] hover:bg-[#374151] text-white text-xs font-medium transition-colors cursor-pointer"
										>
											<span>{activeTopic.targetLabel || 'Buka Menu Terkait'}</span>
											<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
												<line x1="5" y1="12" x2="19" y2="12" />
												<polyline points="12 5 19 12 12 19" />
											</svg>
										</button>
									</div>
								{/if}
							</div>
						{/if}
					</div>
				</div>

				<!-- Direct Telegram Bot Support Banner -->
				<div class="rounded-2xl border border-[#D1E0D3] bg-[#EEF5F0] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
					<div class="flex items-start gap-3">
						<div class="w-9 h-9 rounded-xl bg-[#16A34A] text-white flex items-center justify-center shrink-0 mt-0.5">
							<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
								<line x1="22" y1="2" x2="11" y2="13" />
								<polygon points="22 2 15 22 11 13 2 9 22 2" />
							</svg>
						</div>
						<div>
							<div class="text-xs sm:text-sm font-semibold text-[#14532D]">
								Butuh bantuan lebih lanjut? Chat Bot Telegram Meseid
							</div>
							<p class="text-xs text-[#166534] mt-0.5">
								Tes atau chat langsung ke asisten resmi Meseid ({SUPPORT_TELEGRAM_HANDLE}) 24/7, atau kirim email ke
								<a href={`mailto:${SUPPORT_EMAIL}`} class="font-semibold underline hover:text-[#14532D]">{SUPPORT_EMAIL}</a>.
							</p>
						</div>
					</div>
					<a
						href={SUPPORT_TELEGRAM_URL}
						target="_blank"
						rel="noopener noreferrer"
						class="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#1D5E37] text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
					>
						<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<line x1="22" y1="2" x2="11" y2="13" />
							<polygon points="22 2 15 22 11 13 2 9 22 2" />
						</svg>
						<span>Chat Telegram</span>
						<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<line x1="7" y1="17" x2="17" y2="7" />
							<polyline points="7 7 17 7 17 17" />
						</svg>
					</a>
				</div>
			</div>
		</div>
	</div>
{/if}
