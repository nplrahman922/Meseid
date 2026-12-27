<script lang="ts">
	import type { GovernanceOwnerRow } from '../penangguhan-akun.types';

	interface Props {
		suspendedOwners: GovernanceOwnerRow[];
		loading: boolean;
		onUnsuspend: (ownerId: string, reason: string) => Promise<void>;
	}

	let { suspendedOwners, loading, onUnsuspend }: Props = $props();

	let activeRestoreId = $state<string | null>(null);
	let restoreReason = $state('');
	let busyId = $state<string | null>(null);

	function openRestore(ownerId: string) {
		activeRestoreId = ownerId;
		restoreReason = '';
	}

	async function handleConfirmRestore(ownerId: string) {
		if (restoreReason.trim().length < 5) return;
		busyId = ownerId;
		try {
			await onUnsuspend(ownerId, restoreReason.trim());
			activeRestoreId = null;
			restoreReason = '';
		} finally {
			busyId = null;
		}
	}
</script>

<section class="bg-white rounded-2xl border border-[#E4E6E2] shadow-2xs overflow-hidden font-inter">
	<div class="px-5 py-4 border-b border-[#F4F5F3] flex items-center justify-between gap-3">
		<div>
			<h2 class="text-sm font-inter font-semibold text-[#1F2421]">Daftar Akun Ditangguhkan (Suspended)</h2>
			<p class="text-xs text-[#6B726D] mt-0.5">
				Tenant yang saat ini dibekukan aksesnya beserta alasan penangguhan dan opsi pemulihan.
			</p>
		</div>
		<span class="px-2.5 py-1 text-xs font-medium rounded-full border whitespace-nowrap {suspendedOwners.length > 0 ? 'bg-red-50 text-red-700 border-red-200' : 'bg-[#E9F9EA] text-[#1B4332] border-[#D5E2D9]'}">
			{suspendedOwners.length} Akun
		</span>
	</div>

	<div class="p-5">
		{#if loading}
			<p class="text-xs text-[#6B726D] py-6 text-center">Memuat daftar akun ditangguhkan...</p>
		{:else if suspendedOwners.length === 0}
			<div class="py-8 text-center rounded-xl border border-dashed border-[#D1D5DB] bg-[#F7F8F6]">
				<p class="text-sm font-semibold text-[#1B4332]">Tidak ada akun yang ditangguhkan</p>
				<p class="text-xs text-[#6B726D] mt-1">
					Seluruh tenant owner yang terdaftar saat ini berstatus aktif.
				</p>
			</div>
		{:else}
			<div class="space-y-3">
				{#each suspendedOwners as owner (owner.ownerId)}
					<div class="p-4 rounded-xl border border-red-200 bg-red-50/30 space-y-3">
						<div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
							<div class="min-w-0">
								<div class="flex flex-wrap items-center gap-2">
									<span class="px-2 py-0.5 text-[10px] font-bold uppercase rounded-full bg-red-100 text-red-800 border border-red-200">
										suspended
									</span>
									<p class="text-sm font-bold text-[#111827]">{owner.businessName}</p>
									<span class="text-xs text-[#6B726D]">({owner.email})</span>
								</div>
								<p class="text-xs text-red-900 mt-1.5 break-words">
									<span class="font-semibold">Alasan:</span>
									{owner.suspendedReason || 'Tidak ada catatan alasan.'}
								</p>
							</div>
							<div class="shrink-0">
								{#if activeRestoreId !== owner.ownerId}
									<button
										type="button"
										onclick={() => openRestore(owner.ownerId)}
										class="inline-flex items-center gap-1.5 text-xs font-medium px-3.5 py-2 rounded-xl bg-[#1B4332] text-white hover:bg-[#0B5723] transition-colors cursor-pointer"
									>
										<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
											<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
											<polyline points="22 4 12 14.01 9 11.01" />
										</svg>
										<span>Aktifkan Kembali</span>
									</button>
								{/if}
							</div>
						</div>

						{#if activeRestoreId === owner.ownerId}
							<div class="pt-3 border-t border-red-200/70 flex flex-col sm:flex-row gap-2">
								<input
									type="text"
									bind:value={restoreReason}
									maxlength="500"
									placeholder="Catatan alasan pemulihan (min. 5 karakter)..."
									class="flex-1 text-xs font-inter text-[#111827] placeholder:text-[#8A918C] px-3 py-2 rounded-xl border border-[#D1D5DB] bg-white focus:outline-none focus:border-[#1B4332]"
								/>
								<button
									type="button"
									disabled={busyId === owner.ownerId || restoreReason.trim().length < 5}
									onclick={() => handleConfirmRestore(owner.ownerId)}
									class="inline-flex items-center justify-center gap-1.5 text-xs font-medium px-3.5 py-2 rounded-xl bg-[#1B4332] text-white hover:bg-[#0B5723] disabled:opacity-40 cursor-pointer"
								>
									<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
										<polyline points="20 6 9 17 4 12" />
									</svg>
									<span>{busyId === owner.ownerId ? 'Memulihkan...' : 'Konfirmasi Aktifkan'}</span>
								</button>
								<button
									type="button"
									onclick={() => (activeRestoreId = null)}
									class="text-xs px-3 py-2 rounded-lg border border-[#D1D5DB] bg-white text-[#4B5563] hover:bg-[#F4F5F3] cursor-pointer"
								>
									Batal
								</button>
							</div>
						{/if}
					</div>
				{/each}
			</div>
		{/if}
	</div>
</section>
