<script lang="ts">
	interface Props {
		businessName: string;
		reason?: string | null;
		onLogout: () => void;
	}

	let { businessName, reason, onLogout }: Props = $props();
</script>

<main data-shell="owner" class="min-h-screen w-full flex flex-col items-center justify-center bg-[#F3F3EE] px-4 py-10 font-inter">
	<div class="w-full max-w-md bg-white rounded-2xl border border-red-200 shadow-sm p-6 sm:p-8 text-center">
		<div class="w-12 h-12 rounded-full bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto mb-4">
			<svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
				<path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
			</svg>
		</div>
		<h1 class="text-lg font-extrabold text-[#111827]">Akun Usaha Ditangguhkan</h1>
		<p class="text-xs text-[#4B5563] mt-1.5">
			Akses panel dan layanan bot otomatis untuk <strong>{businessName}</strong> sedang dinonaktifkan sementara oleh Administrator Meseid.
		</p>

		{#if reason}
			<div class="mt-4 p-3.5 rounded-xl bg-red-50 border border-red-100 text-left">
				<p class="text-[11px] font-semibold uppercase tracking-wide text-red-800">
					Alasan Penangguhan
				</p>
				<p class="text-xs text-red-900 mt-1 break-words">{reason}</p>
			</div>
		{/if}

		<p class="text-[11px] text-[#6B726D] mt-4">
			Jika menurut Anda ini adalah kekeliruan atau masalah telah diselesaikan, silakan hubungi tim dukungan Meseid untuk proses peninjauan dan reaktivasi akun.
		</p>

		<button
			type="button"
			onclick={onLogout}
			class="mt-5 w-full px-4 py-2.5 rounded-xl bg-[#111827] text-white text-xs font-semibold hover:bg-[#1F2937] transition cursor-pointer"
		>
			Keluar dari Akun
		</button>
	</div>
</main>
