<script lang="ts">
	import type { OwnerProfile } from '../pengaturan.types';

	interface Props {
		initialData?: OwnerProfile;
		isSaving?: boolean;
		onSave?: (data: OwnerProfile) => Promise<void> | void;
	}

	let {
		initialData = {
			ownerName: '',
			email: '',
			role: 'Owner · Pemilik usaha'
		},
		isSaving = false,
		onSave
	}: Props = $props();

	let ownerName = $state('');
	let email = $derived(initialData.email);
	let role = $derived(initialData.role);
	let isSaved = $state(false);

	$effect(() => {
		ownerName = initialData.ownerName;
	});

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		const trimmedName = ownerName.trim();
		if (!trimmedName || isSaving) return;
		await onSave?.({ ownerName: trimmedName, email, role });
		isSaved = true;
		setTimeout(() => {
			isSaved = false;
		}, 3000);
	}
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-5">
	<h2 class="text-base sm:text-lg font-semibold text-[#1F2421]">
		Profil Owner
	</h2>

	<form onsubmit={handleSubmit} class="space-y-4">
		<!-- Nama Pemilik -->
		<div class="space-y-1.5">
			<label for="owner-name" class="block text-xs font-semibold text-[#1F2421]">
				Nama pemilik
			</label>
			<input
				id="owner-name"
				type="text"
				required
				placeholder="Nama panggilan / pemilik usaha"
				bind:value={ownerName}
				class="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-[#D1D5DB] rounded-lg text-[#1F2421] focus:outline-none focus:ring-1 focus:ring-[#16A34A] focus:border-[#16A34A]"
			/>
		</div>

		<!-- Email Akun (Read-only terikat Google OAuth) -->
		<div class="space-y-1.5">
			<label for="owner-email" class="block text-xs font-semibold text-[#1F2421]">
				Email akun
			</label>
			<input
				id="owner-email"
				type="email"
				value={email}
				readonly
				class="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-[#FAF9F6] border border-[#E5E5DF] rounded-lg text-[#4B5563] cursor-not-allowed select-none"
			/>
			<p class="text-xs text-[#6B726D]">
				Email terikat dengan akun login Google Anda dan tidak dapat diubah di sini.
			</p>
		</div>

		<!-- Peran (Read-only) -->
		<div class="space-y-1.5">
			<label for="owner-role" class="block text-xs font-semibold text-[#1F2421]">
				Peran
			</label>
			<input
				id="owner-role"
				type="text"
				value={role}
				readonly
				class="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-[#FAF9F6] border border-[#E5E5DF] rounded-lg text-[#4B5563] cursor-not-allowed select-none"
			/>
			<p class="text-xs text-[#6B726D]">
				Hanya Owner yang dapat mengelola data usaha.
			</p>
		</div>

		<!-- Action Button -->
		<div class="pt-2 flex items-center gap-3">
			<button
				type="submit"
				disabled={isSaving || !ownerName.trim()}
				class="px-5 py-2.5 text-xs sm:text-sm font-medium text-white bg-[#22C55E] hover:bg-[#16A34A] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
			>
				{isSaving ? 'Menyimpan...' : 'Simpan profil'}
			</button>
			{#if isSaved && !isSaving}
				<span class="text-xs font-medium text-[#16A34A]">✓ Tersimpan</span>
			{/if}
		</div>
	</form>
</div>
