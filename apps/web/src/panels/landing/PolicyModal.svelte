<script lang="ts">
	import Button from '../../components/Button.svelte';

	interface Props {
		isOpen: boolean;
		onClose: () => void;
	}

	let { isOpen, onClose }: Props = $props();

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			onClose();
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

{#if isOpen}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 md:p-8"
		role="dialog"
		aria-modal="true"
		aria-labelledby="policy-modal-title"
	>
		<!-- Backdrop overlay with blur -->
		<button
			type="button"
			class="fixed inset-0 bg-neutral-900/60 backdrop-blur-xs transition-opacity duration-300"
			onclick={onClose}
			aria-label="Tutup dialog"
		></button>

		<!-- Modal Container -->
		<div
			class="relative w-full max-w-3xl max-h-[88vh] bg-white rounded-3xl shadow-2xl border border-neutral-200/80 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200 z-10"
		>
			<!-- Modal Header -->
			<div class="px-6 sm:px-8 py-5 border-b border-neutral-100 flex items-start justify-between bg-neutral-50/70">
				<div class="space-y-1">
					<div class="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-[#1dd205]/15 text-[#189b05] text-[11px] font-intel font-medium border border-[#1dd205]/25">
						<span>Kebijakan Resmi</span>
						<span>&bull;</span>
						<span>Ketentuan Layanan</span>
					</div>
					<h3 id="policy-modal-title" class="text-xl sm:text-2xl font-intel font-semibold text-neutral-900">
						Ketentuan Layanan
					</h3>
					<p class="text-xs font-intel text-neutral-500">
						AI Helper Bisnis, dioperasikan oleh Meseid.company &bull; Diperbarui terakhir: Oktober 2026
					</p>
				</div>

				<button
					type="button"
					onclick={onClose}
					class="p-2 -mr-2 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-200/60 rounded-full transition-colors focus:outline-hidden"
					aria-label="Tutup dialog"
				>
					<svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
					</svg>
				</button>
			</div>

			<!-- Scrollable Modal Content -->
			<div class="flex-1 overflow-y-auto px-6 sm:px-8 py-6 space-y-6 text-sm text-neutral-700 font-inter leading-relaxed">
				<!-- Preamble / Summary -->
				<div class="p-4 rounded-2xl bg-neutral-100/70 border border-neutral-200 text-xs sm:text-sm text-neutral-700 font-intel leading-relaxed">
					Ketentuan Layanan ini (&ldquo;Ketentuan&rdquo;) merupakan perjanjian antara Anda dan <strong>Meseid.company</strong> (&ldquo;kami&rdquo;) mengenai penggunaan <strong>AI Helper Bisnis</strong> (&ldquo;Layanan&rdquo;). Harap baca dokumen ini bersama Kebijakan Privasi kami. Dengan membuat akun atau menggunakan Layanan, Anda menyetujui Ketentuan ini. Jika Anda tidak setuju, mohon untuk tidak menggunakan Layanan.
				</div>

				<!-- 1. The Service -->
				<section class="space-y-2">
					<h4 class="font-intel font-semibold text-neutral-900 text-base">
						1. Layanan
					</h4>
					<p>
						AI Helper Bisnis adalah asisten AI yang bekerja langsung di dalam WhatsApp dan Telegram. Layanan ini membantu pemilik bisnis mencatat transaksi, membuat laporan, menganalisis dokumen, mengelola jadwal, serta menjawab pertanyaan pelanggan berdasarkan basis pengetahuan yang disediakan pemilik. Ketersediaan fitur bergantung pada paket langganan Anda dan dapat berkembang sewaktu-waktu.
					</p>
				</section>

				<!-- 2. Who can use it -->
				<section class="space-y-2">
					<h4 class="font-intel font-semibold text-neutral-900 text-base">
						2. Siapa yang Dapat Menggunakan Layanan
					</h4>
					<p>
						Anda harus berusia minimal 18 tahun dan cakap secara hukum untuk mengikatkan diri dalam perjanjian. Jika Anda menggunakan Layanan atas nama suatu badan usaha atau bisnis, Anda menyatakan memiliki wewenang sah untuk bertindak mewakili bisnis tersebut.
					</p>
				</section>

				<!-- 3. Your account -->
				<section class="space-y-2">
					<h4 class="font-intel font-semibold text-neutral-900 text-base">
						3. Akun Anda
					</h4>
					<ul class="list-disc list-inside space-y-1.5 pl-2 text-neutral-600">
						<li>Anda masuk menggunakan akun Google Anda. Anda bertanggung jawab penuh menjaga keamanan akun Google serta perangkat yang menjalankan WhatsApp dan Telegram Anda.</li>
						<li>Informasi yang Anda berikan kepada kami harus akurat dan selalu diperbarui.</li>
						<li>Anda bertanggung jawab atas seluruh aktivitas yang terjadi melalui akun Anda.</li>
						<li>Satu nomor telepon hanya dapat ditautkan ke satu akun.</li>
					</ul>
				</section>

				<!-- 4. Your responsibilities -->
				<section class="space-y-2">
					<h4 class="font-intel font-semibold text-neutral-900 text-base">
						4. Tanggung Jawab Anda
					</h4>
					<p class="font-medium text-neutral-800">Anda setuju untuk:</p>
					<ul class="list-disc list-inside space-y-1 pl-2 text-neutral-600">
						<li>Menggunakan Layanan hanya untuk tujuan bisnis yang sah secara hukum;</li>
						<li>Memberi tahu pelanggan bahwa asisten AI menangani pesan mereka, serta memiliki dasar hukum yang sah untuk memproses data pelanggan tersebut;</li>
						<li>Memeriksa kembali hasil keluaran asisten sebelum menjadikannya dasar keputusan;</li>
						<li>Menjaga keakuratan basis pengetahuan agar pelanggan tidak menerima informasi yang keliru.</li>
					</ul>
					<p class="font-medium text-neutral-800 pt-2">Anda setuju untuk tidak:</p>
					<ul class="list-disc list-inside space-y-1 pl-2 text-neutral-600">
						<li>Mengirim spam, pesan massal tanpa izin, maupun konten yang menipu, melecehkan, atau melanggar hukum;</li>
						<li>Menggunakan Layanan untuk melanggar ketentuan WhatsApp, Telegram, Google, atau platform terhubung lainnya;</li>
						<li>Mencoba mengakses data pengguna lain, menguji celah keamanan atau mengganggu sistem Layanan, maupun mengakali kuota dan kontrol keamanan;</li>
						<li>Menyalin, menjual kembali, atau melakukan rekayasa balik (<em>reverse engineer</em>) terhadap Layanan, kecuali diizinkan oleh peraturan perundang-undangan;</li>
						<li>Mengunggah konten yang tidak Anda miliki hak penggunaannya.</li>
					</ul>
				</section>

				<!-- 5. AI-generated output -->
				<section class="space-y-2">
					<h4 class="font-intel font-semibold text-neutral-900 text-base">
						5. Keluaran yang Dihasilkan AI
					</h4>
					<p>
						Asisten menggunakan kecerdasan buatan sehingga hasilnya dapat keliru, tidak lengkap, atau belum mutakhir. Laporan, ringkasan keuangan, analisis dokumen, maupun templat pajak hanyalah alat bantu kerja. Semua keluaran tersebut bukan merupakan nasihat akuntansi, perpajakan, keuangan, atau hukum, serta tidak menggantikan profesional berlisensi maupun pelaporan resmi. Anda bertanggung jawab penuh atas setiap keputusan bisnis dan pelaporan yang Anda ajukan berdasarkan hasil tersebut.
					</p>
				</section>

				<!-- 6. WhatsApp connection and its risks (SPECIAL HIGHLIGHT) -->
				<section class="p-5 rounded-2xl bg-amber-50/70 border-2 border-amber-300/80 space-y-4">
					<div class="flex items-center gap-2.5 text-amber-900 font-intel font-semibold text-base">
						<svg class="w-5 h-5 shrink-0 text-amber-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
							<line x1="12" y1="9" x2="12" y2="13" />
							<line x1="12" y1="17" x2="12.01" y2="17" />
						</svg>
						<span>6. Koneksi WhatsApp dan Risikonya</span>
					</div>
					<p class="text-xs sm:text-sm text-amber-950 leading-relaxed">
						<em>Harap baca bagian ini dengan saksama.</em> Layanan terhubung ke WhatsApp melalui teknologi koneksi pihak ketiga yang bekerja menggunakan jalur WhatsApp Web. Koneksi ini bukan WhatsApp Business Platform resmi, dan tidak dibuat, disetujui, maupun didukung oleh WhatsApp atau Meta.
					</p>

					<p class="text-xs font-semibold uppercase tracking-wider text-amber-900 font-intel">
						Dengan menghubungkan WhatsApp, Anda memahami dan menerima risiko berikut:
					</p>

					<ol class="list-decimal list-inside space-y-2 text-xs sm:text-sm text-amber-950 pl-1">
						<li><strong>Potensi pelanggaran ketentuan WhatsApp:</strong> Penggunaan klien pihak ketiga dan integrasi tidak resmi dapat bertentangan dengan ketentuan layanan WhatsApp, dan WhatsApp berhak mengambil tindakan terhadap akun yang menggunakannya.</li>
						<li><strong>Pembatasan atau pemblokiran nomor:</strong> WhatsApp dapat membatasi, menangguhkan sementara, atau memblokir permanen nomor telepon yang terhubung melalui cara ini, terkadang tanpa peringatan sebelumnya dan tanpa mekanisme banding yang dapat kami kendalikan. Langkah pengamanan seperti pembatasan laju pengiriman (<em>rate limit</em>) dan jeda menyerupai manusia dapat menekan risiko ini, namun tidak dapat menghilangkannya sepenuhnya.</li>
						<li><strong>Kehilangan akses:</strong> Jika suatu nomor diblokir, Anda berisiko kehilangan riwayat percakapan, kontak, grup, serta akses menghubungi pelanggan melalui nomor tersebut. Fitur pencadangan (<em>backup</em>) bawaan WhatsApp kemungkinan tidak dapat memulihkan nomor yang sudah terblokir.</li>
						<li><strong>Kestabilan koneksi:</strong> WhatsApp dapat mengubah protokolnya kapan saja. Koneksi dapat terputus, memerlukan penautan ulang (pindai QR kembali), atau terhenti sementara hingga kami memperbarui sistem Layanan. Pesan juga berpotensi tertunda, terkirim ganda, atau gagal terkirim.</li>
						<li><strong>Akses terhadap nomor tertaut:</strong> Sesi yang tertaut memungkinkan Layanan mengirim dan membaca pesan pada nomor tersebut. Apabila kredensial sesi bocor, pihak lain dapat bertindak seolah-olah sebagai nomor Anda. Kami berupaya melindunginya, namun tidak ada sistem digital yang sepenuhnya kebal.</li>
						<li><strong>Dampak bagi pelanggan:</strong> Jika kanal WhatsApp Anda mengalami gangguan, pelanggan berisiko tidak menerima balasan. Jangan jadikan WhatsApp sebagai satu-satunya saluran komunikasi dengan pelanggan Anda.</li>
					</ol>

					<div class="p-3 bg-white/80 rounded-xl border border-amber-200 text-xs text-amber-900 space-y-1">
						<div class="font-bold font-intel">Saran kami:</div>
						<ul class="list-disc list-inside space-y-0.5">
							<li>Gunakan <strong>nomor khusus untuk asisten</strong>, bukan nomor pribadi atau satu-satunya nomor utama bisnis Anda.</li>
							<li>Hindari mengirim pesan massal (<em>broadcast</em>) atau pesan tanpa persetujuan penerima.</li>
							<li>Sediakan jalur komunikasi cadangan bagi pelanggan, seperti Telegram, telepon, atau email.</li>
						</ul>
					</div>

					<p class="text-xs text-amber-900 italic">
						<strong>Dampak terhadap batasan tanggung jawab:</strong> Sejauh diizinkan oleh hukum yang berlaku, kami tidak bertanggung jawab atas pemblokiran nomor, pembatasan akun, hilangnya riwayat chat, terlewatnya pelanggan, maupun terhentinya operasional bisnis akibat tindakan WhatsApp atau penggunaan koneksi WhatsApp oleh Anda. Anda menggunakan koneksi ini sepenuhnya atas risiko Anda sendiri.
					</p>
				</section>

				<!-- 7. Plans, quotas, and payment -->
				<section class="space-y-2">
					<h4 class="font-intel font-semibold text-neutral-900 text-base">
						7. Paket, Kuota, dan Pembayaran
					</h4>
					<ul class="list-disc list-inside space-y-1 pl-2 text-neutral-600">
						<li>Layanan disediakan dalam beberapa paket dengan batas penggunaan AI (&ldquo;token&rdquo;) serta cakupan fitur tertentu. Daftar paket dan harga terbaru tercantum di dashboard Anda.</li>
						<li>Biaya dibayarkan di muka melalui gerbang pembayaran (<em>payment gateway</em>) resmi kami. Harga dapat mencakup pajak sesuai ketentuan yang berlaku.</li>
						<li>Jika kuota Anda habis, fitur AI dapat dijeda sementara hingga periode berikutnya atau hingga Anda melakukan peningkatan paket (<em>upgrade</em>).</li>
						<li>Langganan diperpanjang setiap periode kecuali dibatalkan, dan biaya yang telah dibayarkan tidak dapat dikembalikan kecuali diwajibkan oleh hukum.</li>
						<li>Kami dapat mengubah harga atau rincian paket dengan pemberitahuan yang wajar, dan berlaku mulai periode penagihan Anda berikutnya.</li>
					</ul>
				</section>

				<!-- 8. Third-party services -->
				<section class="space-y-2">
					<h4 class="font-intel font-semibold text-neutral-900 text-base">
						8. Layanan Pihak Ketiga
					</h4>
					<p>
						Layanan ini bergantung pada pihak ketiga seperti Google, WhatsApp, Telegram, penyedia model AI, gerbang pembayaran, dan penyedia hosting. Ketentuan masing-masing pihak tersebut tetap berlaku bagi Anda saat menggunakannya melalui Layanan kami. Kami tidak mengendalikan pihak ketiga tersebut dan tidak bertanggung jawab atas gangguan, perubahan, atau tindakan mereka.
					</p>
				</section>

				<!-- 9. Your content and our rights -->
				<section class="space-y-2">
					<h4 class="font-intel font-semibold text-neutral-900 text-base">
						9. Konten Anda dan Hak Kami
					</h4>
					<p>
						<strong>Konten Anda</strong> (pesan, dokumen, basis pengetahuan, laporan) tetap menjadi milik Anda. Anda memberikan izin terbatas kepada kami untuk menyimpan, memproses, dan menampilkannya semata-mata untuk menjalankan Layanan bagi Anda sebagaimana dijelaskan dalam Kebijakan Privasi.
					</p>
					<p>
						<strong>Layanan Kami,</strong> termasuk perangkat lunak, desain, dan mereknya, adalah milik kami atau pemberi lisensi kami. Ketentuan ini hanya memberikan hak penggunaan terbatas, non-eksklusif, dan tidak dapat dipindahtangankan kepada Anda, dan tidak lebih dari itu.
					</p>
				</section>

				<!-- 10. Availability and changes -->
				<section class="space-y-2">
					<h4 class="font-intel font-semibold text-neutral-900 text-base">
						10. Ketersediaan dan Perubahan Layanan
					</h4>
					<p>
						Kami berupaya menjaga Layanan tetap beroperasi, namun tidak menjamin Layanan akan selalu bebas gangguan atau bebas kesalahan. Kami dapat melakukan pemeliharaan sistem serta menambah, mengubah, atau menghapus fitur. Jika kami membuat perubahan yang mengurangi manfaat utama paket berbayar Anda secara signifikan, kami akan memberi tahu Anda sebelumnya sejauh memungkinkan.
					</p>
				</section>

				<!-- 11. Suspension and termination -->
				<section class="space-y-2">
					<h4 class="font-intel font-semibold text-neutral-900 text-base">
						11. Penangguhan dan Penghentian
					</h4>
					<p>
						<strong>Anda</strong> dapat berhenti menggunakan Layanan dan mengajukan penghapusan akun kapan saja.
						<strong>Kami</strong> dapat menangguhkan atau menghentikan akun Anda jika Anda melanggar Ketentuan ini, membahayakan Layanan atau pengguna lain, menunggak pembayaran, atau jika diwajibkan oleh hukum. Saat menangguhkan akun, kami akan mencatat alasannya dan, jika memungkinkan, memberi tahu Anda.
					</p>
				</section>

				<!-- 12. Disclaimer of warranties -->
				<section class="space-y-2">
					<h4 class="font-intel font-semibold text-neutral-900 text-base">
						12. Penyangkalan Jaminan (<em>Disclaimer</em>)
					</h4>
					<p class="text-xs text-neutral-600">
						Layanan disediakan &ldquo;sebagaimana adanya&rdquo; (<em>as is</em>) dan &ldquo;sebagaimana tersedia&rdquo; (<em>as available</em>). Sejauh diizinkan oleh hukum yang berlaku, kami tidak memberikan jaminan apa pun, baik tersurat maupun tersirat, termasuk mengenai keakuratan keluaran AI, kesesuaian untuk tujuan tertentu, operasional tanpa henti, maupun keberlanjutan platform pihak ketiga yang terhubung.
					</p>
				</section>

				<!-- 13. Limitation of liability -->
				<section class="space-y-2">
					<h4 class="font-intel font-semibold text-neutral-900 text-base">
						13. Batasan Tanggung Jawab
					</h4>
					<p class="text-xs text-neutral-600">
						Sejauh diizinkan oleh hukum yang berlaku, kami tidak bertanggung jawab atas kerugian tidak langsung, insidental, khusus, atau konsekuensial, termasuk hilangnya keuntungan, pendapatan, data, maupun reputasi usaha (<em>goodwill</em>). Total tanggung jawab kami atas klaim apa pun terkait Layanan tidak akan melebihi jumlah biaya yang telah Anda bayarkan kepada kami dalam 12 bulan sebelum klaim diajukan.
					</p>
				</section>

				<!-- 14. Indemnity -->
				<section class="space-y-2">
					<h4 class="font-intel font-semibold text-neutral-900 text-base">
						14. Ganti Rugi
					</h4>
					<p class="text-xs text-neutral-600">
						Anda setuju untuk membela dan mengganti kerugian kami atas segala klaim maupun kerugian yang timbul dari konten Anda, data pelanggan yang Anda sediakan, pelanggaran Anda terhadap Ketentuan ini, atau pelanggaran terhadap hukum maupun hak pihak ketiga, sejauh diizinkan oleh peraturan perundang-undangan.
					</p>
				</section>

				<!-- 15. Changes to these Terms -->
				<section class="space-y-2">
					<h4 class="font-intel font-semibold text-neutral-900 text-base">
						15. Perubahan atas Ketentuan Ini
					</h4>
					<p>
						Kami dapat memperbarui Ketentuan ini sewaktu-waktu. Versi terbaru akan ditampilkan dengan tanggal &ldquo;Diperbarui terakhir&rdquo; yang baru, dan untuk perubahan signifikan kami akan memberi tahu Anda melalui dashboard atau email. Jika Anda terus menggunakan Layanan setelah perubahan berlaku, Anda dianggap menyetujui perubahan tersebut.
					</p>
				</section>

				<!-- 16. Governing law and disputes -->
				<section class="space-y-2">
					<h4 class="font-intel font-semibold text-neutral-900 text-base">
						16. Hukum yang Berlaku dan Penyelesaian Sengketa
					</h4>
					<p>
						Ketentuan ini diatur oleh hukum Republik Indonesia. Setiap sengketa akan diupayakan terlebih dahulu melalui musyawarah dengan iktikad baik. Apabila musyawarah tidak mencapai mufakat, sengketa akan diselesaikan melalui pengadilan di Balikpapan / Jakarta, kecuali ditentukan lain oleh hukum.
					</p>
				</section>

				<!-- 17. Contact us -->
				<section class="p-4 rounded-2xl bg-neutral-100/70 border border-neutral-200/80 space-y-1">
					<h4 class="font-intel font-semibold text-neutral-900 text-base">
						17. Hubungi Kami
					</h4>
					<p class="text-xs sm:text-sm font-intel text-neutral-700">
						<strong>Meseid.company</strong><br />
						Email: <a href="mailto:idmeseid@gmail.com" class="text-[#189b05] hover:underline">idmeseid@gmail.com</a>
					</p>
				</section>
			</div>

			<!-- Modal Footer -->
			<div class="px-6 sm:px-8 py-4 border-t border-neutral-100 bg-neutral-50/70 flex items-center justify-between">
				<span class="text-xs font-intel text-neutral-400">
					Tekan Esc untuk menutup
				</span>
				<Button variant="primary" size="sm" pill={true} onclick={onClose}>
					Saya Mengerti
				</Button>
			</div>
		</div>
	</div>
{/if}
