<script lang="ts">
	import { getKnowledgeBaseMediaUrl } from '../knowledge-base-api.service';
	import type { KnowledgeBaseMedia, PendingMediaUpload } from '../knowledge-base.types';

	interface Props {
		kbId?: string | null;
		existingMedia?: KnowledgeBaseMedia[];
		pendingUploads?: PendingMediaUpload[];
		disabled?: boolean;
		onAddFiles: (files: FileList, altDescription?: string) => void;
		onRemovePending: (index: number) => void;
		onDeleteExisting?: (mediaId: string) => Promise<void> | void;
	}

	let {
		kbId = null,
		existingMedia = [],
		pendingUploads = [],
		disabled = false,
		onAddFiles,
		onRemovePending,
		onDeleteExisting
	}: Props = $props();

	let altNote = $state('');
	let deletingId = $state<string | null>(null);
	const totalCount = $derived(existingMedia.length + pendingUploads.length);

	function handleFilePick(e: Event) {
		const input = e.target as HTMLInputElement;
		if (input.files && input.files.length > 0) {
			onAddFiles(input.files, altNote);
			input.value = '';
		}
	}

	async function handleDeleteExisting(mediaId: string) {
		if (!onDeleteExisting) return;
		deletingId = mediaId;
		try {
			await onDeleteExisting(mediaId);
		} finally {
			deletingId = null;
		}
	}
</script>

<div class="space-y-2 p-3 rounded-xl border border-dashed border-[#D1D5DB] bg-[#FAF9F6]">
	<div class="flex items-center justify-between gap-2">
		<span class="font-medium text-[#1F2421]">Lampiran Foto / Poster (Opsional)</span>
		<span class="text-[11px] text-[#6B726D]">{totalCount}/3 foto · Maks 5 MB</span>
	</div>

	<input
		type="text"
		bind:value={altNote}
		{disabled}
		placeholder="Keterangan singkat foto untuk AI (opsional, mis. Poster paket harga kelas)"
		class="w-full px-3 py-1.5 bg-white border border-[#E5E5DF] rounded-lg text-[11px] font-inter text-[#1F2421] placeholder-[#9CA3AF] focus:outline-none focus:ring-1 focus:ring-[#1D5E37]"
	/>

	{#if existingMedia.length > 0 || pendingUploads.length > 0}
		<div class="grid grid-cols-3 gap-2 pt-1">
			{#each existingMedia as item (item.id)}
				<div class="relative group rounded-lg overflow-hidden border border-[#E5E5DF] bg-white">
					{#if kbId}
						<img
							src={getKnowledgeBaseMediaUrl(kbId, item.id)}
							alt={item.alt_description || item.file_name}
							class="w-full h-20 object-cover"
						/>
					{/if}
					<button
						type="button"
						onclick={() => handleDeleteExisting(item.id)}
						disabled={disabled || deletingId === item.id}
						class="absolute top-1 right-1 px-1.5 py-0.5 text-[10px] font-medium bg-black/70 text-white rounded hover:bg-red-600 cursor-pointer"
					>
						{deletingId === item.id ? '...' : 'Hapus'}
					</button>
					<div class="px-1.5 py-1 text-[10px] text-[#4B5563] truncate" title={item.file_name}>
						{item.file_name}
					</div>
				</div>
			{/each}

			{#each pendingUploads as pending, idx (idx)}
				<div class="relative rounded-lg overflow-hidden border border-[#1D5E37]/40 bg-white">
					<img
						src={URL.createObjectURL(pending.file)}
						alt={pending.file.name}
						class="w-full h-20 object-cover"
					/>
					<button
						type="button"
						onclick={() => onRemovePending(idx)}
						{disabled}
						class="absolute top-1 right-1 px-1.5 py-0.5 text-[10px] font-medium bg-black/70 text-white rounded hover:bg-red-600 cursor-pointer"
					>
						Batal
					</button>
					<div class="px-1.5 py-1 text-[10px] text-[#1D5E37] truncate" title={pending.file.name}>
						Siap upload: {pending.file.name}
					</div>
				</div>
			{/each}
		</div>
	{/if}

	{#if totalCount < 3}
		<label
			class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#D1D5DB] hover:border-[#1D5E37] text-[#1F2421] rounded-lg text-[11px] font-medium cursor-pointer"
		>
			<span>+ Pilih Foto (JPG/PNG/WEBP)</span>
			<input
				type="file"
				accept="image/jpeg,image/png,image/webp"
				multiple
				{disabled}
				onchange={handleFilePick}
				class="sr-only"
			/>
		</label>
	{/if}
</div>
