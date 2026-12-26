<script lang="ts">
	interface Props {
		isOpen: boolean;
		onClose: () => void;
		onAgree?: () => void;
	}

	let { isOpen, onClose, onAgree }: Props = $props();

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			onClose();
		}
	}

	function handleAgree() {
		if (onAgree) {
			onAgree();
		} else {
			onClose();
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

{#if isOpen}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 md:p-8 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200"
		role="dialog"
		aria-modal="true"
		aria-labelledby="terms-modal-title"
	>
		<!-- Backdrop click to close -->
		<button
			type="button"
			class="fixed inset-0 w-full h-full cursor-default bg-transparent -z-10"
			onclick={onClose}
			aria-label="Tutup dialog"
		></button>

		<!-- Modal Container -->
		<div
			class="relative w-full max-w-3xl max-h-[88vh] bg-white rounded-[28px] shadow-2xl border border-neutral-200 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200 z-10 font-intel select-none"
		>
			<!-- Modal Header -->
			<div class="px-6 sm:px-8 py-5 border-b border-neutral-100 flex items-start justify-between bg-neutral-50/70">
				<div class="space-y-1">
					<div class="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-[#5FD068]/15 text-[#189b05] text-[11px] font-intel font-medium border border-[#5FD068]/25">
						<span>Ketentuan Resmi</span>
						<span>&bull;</span>
						<span>Ketentuan Layanan &amp; Kebijakan Penggunaan</span>
					</div>
					<h3 id="terms-modal-title" class="text-xl sm:text-2xl font-intel font-semibold text-neutral-900 tracking-tight">
						Ketentuan Layanan &amp; Kebijakan Integrasi Bot
					</h3>
					<p class="text-xs font-intel text-neutral-500">
						AI Helper Bisnis oleh Meseid.company &bull; Diperbarui terakhir: Oktober 2026
					</p>
				</div>

				<button
					type="button"
					onclick={onClose}
					class="p-2 -mr-2 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-200/60 rounded-full transition-colors cursor-pointer"
					aria-label="Tutup dialog"
				>
					<svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
					</svg>
				</button>
			</div>

			<!-- Scrollable Modal Content -->
			<div class="flex-1 overflow-y-auto px-6 sm:px-8 py-6 space-y-6 text-sm text-neutral-700 leading-relaxed font-intel select-text">
				<!-- Preamble / Summary -->
				<div class="p-4 rounded-2xl bg-neutral-100/80 border border-neutral-200 text-xs sm:text-sm text-neutral-700 leading-relaxed">
					Ketentuan Layanan ini (&ldquo;Ketentuan&rdquo;) mengatur penggunaan <strong>Meseid</strong> beserta platform <strong>AI Helper Bisnis</strong> (&ldquo;Layanan&rdquo;) yang dioperasikan oleh <strong>Meseid.company</strong>. Dengan menghubungkan bot, mengakses platform, atau mencentang kotak persetujuan, Anda menyatakan telah membaca, memahami, dan menyetujui Ketentuan ini. Jika tidak setuju, mohon untuk tidak melanjutkan.
				</div>

				<!-- 1. The Service & Scope -->
				<section class="space-y-2">
					<h4 class="font-semibold text-neutral-900 text-base">
						1. Layanan &amp; Kemampuan
					</h4>
					<p class="text-neutral-600 text-xs sm:text-sm leading-relaxed">
						Meseid menyediakan asisten berbasis AI yang dirancang khusus bagi pelaku usaha mikro, kecil, dan menengah (UMKM). Sistem bekerja melalui kanal pesan (WhatsApp &amp; Telegram) untuk membantu pemilik usaha melakukan pembukuan, mencatat transaksi keuangan, menyusun laporan, menjawab pertanyaan pelanggan berdasarkan basis pengetahuan Anda, serta mengirimkan pengingat jadwal bisnis secara otomatis.
					</p>
				</section>

				<!-- 2. Eligibility & Business Authority -->
				<section class="space-y-2">
					<h4 class="font-semibold text-neutral-900 text-base">
						2. Kelayakan &amp; Kewenangan Usaha
					</h4>
					<p class="text-neutral-600 text-xs sm:text-sm leading-relaxed">
						Anda harus berusia minimal 18 tahun atau cakap hukum sesuai peraturan yang berlaku. Apabila menggunakan Layanan atas nama badan usaha atau perusahaan, Anda menyatakan memiliki wewenang penuh untuk mengikat badan usaha tersebut pada Ketentuan ini.
					</p>
				</section>

				<!-- 3. Account & Bot Credential Security -->
				<section class="space-y-2">
					<h4 class="font-semibold text-neutral-900 text-base">
						3. Keamanan Akun &amp; Kredensial
					</h4>
					<ul class="list-disc list-inside space-y-1.5 pl-2 text-neutral-600 text-xs sm:text-sm">
						<li>Anda masuk menggunakan akun Google terautentikasi dan bertanggung jawab menjaga kerahasiaannya.</li>
						<li>Anda bertanggung jawab penuh menjaga keamanan kode token Bot Telegram serta perangkat yang tertaut dengan sesi WhatsApp Anda.</li>
						<li>Jangan pernah membagikan, mempublikasikan, atau membocorkan kredensial bot Anda. Jika token bot Telegram bocor, segera cabut melalui @BotFather.</li>
					</ul>
				</section>

				<!-- 4. Acceptable Use & User Obligations -->
				<section class="space-y-2">
					<h4 class="font-semibold text-neutral-900 text-base">
						4. Penggunaan yang Wajar &amp; Kewajiban Pengguna
					</h4>
					<p class="font-medium text-neutral-800 text-xs sm:text-sm">Anda setuju untuk:</p>
					<ul class="list-disc list-inside space-y-1 pl-2 text-neutral-600 text-xs sm:text-sm">
						<li>Menggunakan Layanan secara eksklusif untuk operasional dan kebutuhan bisnis yang sah;</li>
						<li>Memberi tahu pelanggan bahwa asisten AI otomatis dapat menangani pertanyaan layanan pelanggan awal;</li>
						<li>Menjaga isi Basis Pengetahuan agar tetap akurat, relevan, dan sopan sehingga tidak menyesatkan pelanggan;</li>
						<li>Memeriksa dan memverifikasi ulang catatan keuangan serta ringkasan bisnis buatan AI sebelum pelaporan resmi.</li>
					</ul>
					<p class="font-medium text-neutral-800 text-xs sm:text-sm pt-2">Anda dilarang keras untuk:</p>
					<ul class="list-disc list-inside space-y-1 pl-2 text-neutral-600 text-xs sm:text-sm">
						<li>Mengirim spam massal tanpa izin, promosi menipu, atau pesan bernada pelecehan kepada daftar pelanggan;</li>
						<li>Melanggar Kebijakan Perdagangan WhatsApp, Ketentuan Layanan Meta, maupun Panduan Platform Bot Telegram;</li>
						<li>Mencoba membongkar sistem, mengeksploitasi celah keamanan, memindai jalur akses internal, atau mengakali batasan kuota.</li>
					</ul>
				</section>

				<!-- 5. WhatsApp Connection & Special Risk Acknowledgment -->
				<section class="p-5 rounded-2xl bg-amber-50/80 border-2 border-amber-300/80 space-y-3">
					<div class="flex items-center gap-2 text-amber-900 font-semibold text-base">
						<svg class="w-5 h-5 shrink-0 text-amber-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
							<line x1="12" y1="9" x2="12" y2="13" />
							<line x1="12" y1="17" x2="12.01" y2="17" />
						</svg>
						<span>5. Pemberitahuan Risiko Integrasi Tidak Resmi WhatsApp</span>
					</div>
					<p class="text-xs sm:text-sm text-amber-950 leading-relaxed">
						<em>Pemberitahuan penting:</em> Meseid terhubung ke WhatsApp menggunakan teknologi koneksi pihak ketiga berbasis WhatsApp Web. Ini merupakan koneksi tidak resmi dan tidak dibuat, disponsori, disetujui, maupun didukung secara resmi oleh WhatsApp atau Meta Platforms, Inc.
					</p>
					<ul class="list-disc list-inside space-y-1.5 text-xs sm:text-sm text-amber-950 pl-1">
						<li><strong>Risiko Pembatasan / Pemblokiran Akun:</strong> WhatsApp secara aktif memantau aktivitas otomatis dan dapat membatasi atau memblokir secara permanen nomor yang memakai integrasi tidak resmi tanpa pemberitahuan sebelumnya.</li>
						<li><strong>Kestabilan Koneksi:</strong> Pembaruan protokol di sisi WhatsApp dapat mengganggu pengiriman atau penerimaan pesan untuk sementara waktu hingga penyesuaian sistem diterapkan.</li>
						<li><strong>Langkah Mitigasi yang Disarankan:</strong> Selalu gunakan nomor bisnis terpisah daripada nomor pribadi Anda, hindari mengirim pesan massal ke kontak acak, dan sediakan kanal kontak cadangan (seperti Telegram atau email).</li>
					</ul>
					<p class="text-xs text-amber-900 italic pt-1">
						Meseid tidak bertanggung jawab atas penangguhan akun, hilangnya riwayat percakapan, atau terhentinya operasional bisnis akibat tindakan pihak platform maupun penegakan kebijakan mereka.
					</p>
				</section>

				<!-- 6. AI Output & Financial Advisory Disclaimer -->
				<section class="space-y-2">
					<h4 class="font-semibold text-neutral-900 text-base">
						6. Keluaran AI &amp; Penafian Nasihat Keuangan
					</h4>
					<p class="text-neutral-600 text-xs sm:text-sm leading-relaxed">
						Keluaran yang dihasilkan Meseid (termasuk entri pembukuan otomatis, kategorisasi arus kas, grafik ringkasan, dan draf balasan) diproses menggunakan kecerdasan buatan. <strong>Meseid bukan akuntan publik bersertifikat (CPA), konsultan pajak, maupun firma hukum.</strong> Hasil AI berfungsi sebagai alat bantu analisis dan tidak menggantikan konsultasi keuangan atau hukum profesional. Anda bertanggung jawab penuh memverifikasi seluruh angka sebelum mengajukan laporan pajak atau kepatuhan resmi.
					</p>
				</section>

				<!-- 7. Data Privacy & Ownership -->
				<section class="space-y-2">
					<h4 class="font-semibold text-neutral-900 text-base">
						7. Privasi &amp; Kepemilikan Data
					</h4>
					<p class="text-neutral-600 text-xs sm:text-sm leading-relaxed">
						<strong>Data Anda adalah milik Anda:</strong> Catatan bisnis, angka keuangan, percakapan pelanggan, dan basis pengetahuan tetap menjadi hak milik eksklusif Anda. Meseid hanya mengakses, menyimpan, dan memproses data tersebut untuk menjalankan fungsi asisten dan menghasilkan laporan bisnis Anda. Kami tidak menjual data bisnis maupun informasi pelanggan Anda kepada pihak ketiga.
					</p>
				</section>

				<!-- 8. Service Modification & Maintenance -->
				<section class="space-y-2">
					<h4 class="font-semibold text-neutral-900 text-base">
						8. Ketersediaan &amp; Pembaruan Sistem
					</h4>
					<p class="text-neutral-600 text-xs sm:text-sm leading-relaxed">
						Kami berupaya menjaga keandalan dan ketersediaan Layanan setinggi mungkin. Namun, Layanan disediakan berdasarkan kondisi &ldquo;sebagaimana adanya&rdquo; (<em>as is</em>) dan &ldquo;sebagaimana tersedia&rdquo; (<em>as available</em>). Kami berhak menerapkan pembaruan, peningkatan model AI, atau pemeliharaan infrastruktur berkala dengan gangguan seminimal mungkin.
					</p>
				</section>

				<!-- 9. Governing Law & Dispute Resolution -->
				<section class="space-y-2">
					<h4 class="font-semibold text-neutral-900 text-base">
						9. Hukum yang Berlaku
					</h4>
					<p class="text-neutral-600 text-xs sm:text-sm leading-relaxed">
						Ketentuan ini diatur dan ditafsirkan berdasarkan hukum Republik Indonesia. Setiap perselisihan yang timbul akan diselesaikan terlebih dahulu secara musyawarah dan iktikad baik antarpara pihak.
					</p>
				</section>

				<!-- 10. Contact Us -->
				<section class="p-4 rounded-2xl bg-neutral-100/70 border border-neutral-200/80 space-y-1">
					<h4 class="font-semibold text-neutral-900 text-sm">
						10. Kontak &amp; Dukungan
					</h4>
					<p class="text-xs sm:text-sm text-neutral-700">
						<strong>Meseid.company</strong><br />
						Dukungan Pelanggan &amp; Teknis: <a href="mailto:idmeseid@gmail.com" class="text-[#189b05] hover:underline">idmeseid@gmail.com</a>
					</p>
				</section>
			</div>

			<!-- Modal Footer -->
			<div class="px-6 sm:px-8 py-4 border-t border-neutral-100 bg-neutral-50/70 flex items-center justify-between">
				<span class="text-xs font-intel text-neutral-400 hidden sm:inline">
					Tekan Esc untuk menutup
				</span>

				<div class="flex items-center gap-3 w-full sm:w-auto justify-end">
					<button
						type="button"
						onclick={onClose}
						class="px-5 py-2.5 rounded-full text-xs sm:text-sm font-intel text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200/60 transition-colors cursor-pointer"
					>
						Tutup
					</button>
					<button
						type="button"
						onclick={handleAgree}
						class="px-6 py-2.5 rounded-full text-xs sm:text-sm font-intel font-normal bg-[#5FD068] hover:bg-[#4ebb57] text-white shadow-2xs hover:shadow-xs transition-all active:scale-95 cursor-pointer flex items-center gap-1.5"
					>
						<span>Saya Setuju dengan Ketentuan</span>
						<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<polyline points="20 6 9 17 4 12" />
						</svg>
					</button>
				</div>
			</div>
		</div>
	</div>
{/if}

