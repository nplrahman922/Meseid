<script lang="ts">
	import type { GovernanceOwnerRow } from '../penangguhan-akun.types';

	interface Props {
		activeOwners: GovernanceOwnerRow[];
		loading: boolean;
		onSuspend: (ownerId: string, reason: string) => Promise<void>;
	}

	let { activeOwners, loading, onSuspend }: Props = $props();

	let selectedOwnerId = $state('');
	let reason = $state('');
	let showConfirmModal = $state(false);
	let submitting = $state(false);

	let selectedOwner = $derived(
		activeOwners.find((o) => o.ownerId === selectedOwnerId) || null
	);
	let isReasonValid = $derived(reason.trim().length >= 10);

	function openConfirm(e: Event) {
		e.preventDefault();
		if (!selectedOwner || !isReasonValid) return;
		showConfirmModal = true;
	}

	async function handleConfirmSuspend() {
		if (!selectedOwner || !isReasonValid) return;
		submitting = true;
		try {
			await onSuspend(selectedOwner.ownerId, reason.trim());
			selectedOwnerId = '';
			reason = '';
			showConfirmModal = false;
		} finally {
			submitting = false;
		}
	}
</script>

<section class="relative overflow-hidden bg-white rounded-2xl border border-[#E4E6E2] shadow-2xs font-inter">
	<div class="px-5 py-4 border-b border-[#F4F5F3]">
		<h2 class="text-sm font-inter font-semibold text-[#1F2421]">Tangguhkan Akun Tenant (Suspend)</h2>
		<p class="text-xs font-inter text-[#6B726D] mt-0.5">
			Memblokir akses login &amp; seluruh layanan owner, menghentikan pemrosesan chat AI, serta memutus sesi bot WA/Telegram secara langsung.
		</p>
	</div>

	<form onsubmit={openConfirm} class="p-5 space-y-4">
		<div class="grid grid-cols-1 md:grid-cols-12 gap-4">
			<div class="md:col-span-5">
				<label for="suspend-owner-select" class="block text-[11px] font-medium text-[#374151] mb-1.5">
					Pilih Tenant Owner Aktif
				</label>
				<select
					id="suspend-owner-select"
					bind:value={selectedOwnerId}
					disabled={loading || activeOwners.length === 0}
					class="w-full text-xs font-inter px-3 py-2.5 rounded-xl border border-[#D1D5DB] bg-white text-[#111827] focus:outline-none focus:border-[#1B4332]"
				>
					<option value="">-- Pilih usaha aktif --</option>
					{#each activeOwners as owner (owner.ownerId)}
						<option value={owner.ownerId}>
							{owner.businessName} ({owner.email})
						</option>
					{/each}
				</select>
				{#if !loading && activeOwners.length === 0}
					<p class="text-[11px] text-[#6B726D] mt-1">Tidak ada tenant owner aktif yang tersedia.</p>
				{/if}
			</div>

			<div class="md:col-span-7">
				<label for="suspend-reason-input" class="block text-[11px] font-medium text-[#374151] mb-1.5">
					Alasan Penangguhan <span class="text-red-600">*</span>
					<span class="font-normal text-[#6B726D]">(minimal 10 karakter, tercatat di Audit Trail)</span>
				</label>
				<input
					id="suspend-reason-input"
					type="text"
					bind:value={reason}
					maxlength="500"
					placeholder="Contoh: Pelanggaran syarat layanan — aktivitas spam berulang pada kanal WhatsApp"
					class="w-full text-xs font-inter px-3 py-2.5 rounded-xl border border-[#D1D5DB] bg-white text-[#111827] placeholder:text-[#8A918C] focus:outline-none focus:border-red-400"
				/>
				<p class="text-[11px] mt-1 {isReasonValid ? 'text-[#1B4332]' : 'text-[#6B726D]'}">
					{reason.trim().length}/10 karakter minimum
				</p>
			</div>
		</div>

		<div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#F4F5F3]">
			<p class="text-[11px] text-[#6B726D]">
				Data chat, knowledge base, dan saldo milik tenant tidak dihapus—hanya dibekukan sementara sampai diaktifkan kembali.
			</p>
			<button
				type="submit"
				disabled={!selectedOwner || !isReasonValid}
				class="inline-flex items-center gap-1.5 text-xs font-inter font-medium px-4 py-2.5 rounded-xl bg-red-600 text-white hover:bg-red-700 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
			>
				<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<circle cx="12" cy="12" r="10" />
					<line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
				</svg>
				<span>Tangguhkan Akun</span>
			</button>
		</div>
	</form>
</section>

{#if showConfirmModal && selectedOwner}
	<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
		<div class="w-full max-w-md bg-white rounded-2xl border border-red-200 shadow-xl p-6 space-y-4">
			<div>
				<span class="px-2.5 py-0.5 text-[10px] font-semibold uppercase rounded-full bg-red-100 text-red-800 border border-red-200">
					Konfirmasi Keamanan
				</span>
				<h3 class="text-sm font-inter font-semibold text-[#1F2421] mt-2">
					Tangguhkan "{selectedOwner.businessName}"?
				</h3>
				<p class="text-xs font-inter text-[#4B5563] mt-1">
					Email: <strong>{selectedOwner.email}</strong>
				</p>
			</div>

			<div class="p-3 rounded-xl bg-red-50 border border-red-100 text-xs font-inter text-red-900 space-y-1">
				<p class="font-semibold">Dampak langsung setelah konfirmasi:</p>
				<ul class="list-disc list-inside space-y-0.5 text-[11px]">
					<li>Akses login &amp; seluruh layanan dashboard Owner langsung diblokir.</li>
					<li>Sesi bot WhatsApp &amp; Telegram langsung diputus dan pesan masuk diabaikan.</li>
					<li>Tindakan dicatat permanen pada Audit Trail Admin (tidak dapat dihapus).</li>
				</ul>
			</div>

			<div class="p-3 rounded-xl bg-[#F7F8F6] border border-[#E4E6E2]">
				<p class="text-[10px] font-semibold uppercase text-[#6B726D]">Alasan Tercatat</p>
				<p class="text-xs font-inter text-[#111827] mt-0.5 break-words">{reason.trim()}</p>
			</div>

			<div class="flex items-center justify-end gap-2 pt-1">
				<button
					type="button"
					disabled={submitting}
					onclick={() => (showConfirmModal = false)}
					class="inline-flex items-center gap-1.5 text-xs font-inter font-medium px-3.5 py-2 rounded-xl border border-[#D1D5DB] text-[#374151] hover:bg-[#F4F5F3] cursor-pointer"
				>
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
					<span>Batal</span>
				</button>
				<button
					type="button"
					disabled={submitting}
					onclick={handleConfirmSuspend}
					class="inline-flex items-center gap-1.5 text-xs font-inter font-medium px-4 py-2 rounded-xl bg-red-600 text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
				>
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><line x1="4.93" y1="4.93" x2="19.07" y2="19.07" /></svg>
					<span>{submitting ? 'Memproses...' : 'Ya, Tangguhkan Sekarang'}</span>
				</button>
			</div>
		</div>
	</div>
{/if}
