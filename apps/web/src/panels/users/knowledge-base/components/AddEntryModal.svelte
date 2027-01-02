<script lang="ts">
	import EntryMediaUploader from './EntryMediaUploader.svelte';
	import KbScopeSelector from './KbScopeSelector.svelte';
	import type {
		KnowledgeBaseMedia,
		NewEntryPayload,
		PendingMediaUpload
	} from '../knowledge-base.types';

	interface Props {
		isOpen?: boolean;
		editingKbId?: string | null;
		initialTitle?: string;
		initialCategory?: string;
		initialContent?: string;
		initialIsInternal?: boolean;
		initialSendAsSeparateBubble?: boolean;
		initialVisibilityScope?: 'root' | 'sub_persona_only';
		initialSubPersonaIds?: string[];
		initialMedia?: KnowledgeBaseMedia[];
		availableCategories?: string[];
		onSave?: (payload: NewEntryPayload, pendingMedia: PendingMediaUpload[]) => Promise<void> | void;
		onDeleteExistingMedia?: (kbId: string, mediaId: string) => Promise<void> | void;
		onClose?: () => void;
	}

	let {
		isOpen = false,
		editingKbId = null,
		initialTitle = '',
		initialCategory = 'Produk / Harga',
		initialContent = '',
		initialIsInternal = false,
		initialSendAsSeparateBubble = false,
		initialVisibilityScope = 'root',
		initialSubPersonaIds = [],
		initialMedia = [],
		availableCategories = ['Produk / Harga', 'Jam operasional', 'Produk', 'FAQ', 'Kebijakan'],
		onSave,
		onDeleteExistingMedia,
		onClose
	}: Props = $props();

	let title = $state('');
	let category = $state('Produk / Harga');
	let customCategory = $state('');
	let isCustomCat = $state(false);
	let content = $state('');
	let isInternal = $state(false);
	let sendAsSeparateBubble = $state(false);
	let visibilityScope = $state<'root' | 'sub_persona_only'>('root');
	let subPersonaIds = $state<string[]>([]);
	let existingMedia = $state<KnowledgeBaseMedia[]>([]);
	let pendingUploads = $state<PendingMediaUpload[]>([]);
	let isSaving = $state(false);
	let errorMessage = $state('');

	$effect(() => {
		if (isOpen) {
			title = initialTitle;
			content = initialContent;
			isInternal = initialIsInternal ?? false;
			sendAsSeparateBubble = initialSendAsSeparateBubble ?? false;
			visibilityScope = initialVisibilityScope ?? 'root';
			subPersonaIds = [...(initialSubPersonaIds || [])];
			existingMedia = [...(initialMedia || [])];
			pendingUploads = [];
			errorMessage = '';
			isSaving = false;

			const cat = initialCategory || 'Produk / Harga';
			if (availableCategories.includes(cat)) {
				category = cat;
				isCustomCat = false;
				customCategory = '';
			} else {
				category = 'Lainnya';
				isCustomCat = true;
				customCategory = cat;
			}
		}
	});

	function handleCategoryChange(e: Event) {
		const val = (e.target as HTMLSelectElement).value;
		category = val;
		if (val === 'Lainnya') {
			isCustomCat = true;
		} else {
			isCustomCat = false;
			customCategory = '';
		}
	}

	function handleAddMediaFiles(files: FileList, altDescription?: string) {
		const remaining = Math.max(0, 3 - (existingMedia.length + pendingUploads.length));
		const next: PendingMediaUpload[] = [];
		for (let i = 0; i < Math.min(files.length, remaining); i++) {
			const f = files.item(i);
			if (!f) continue;
			if (f.size > 5 * 1024 * 1024) {
				errorMessage = `File "${f.name}" melebihi batas 5 MB.`;
				continue;
			}
			next.push({ file: f, altDescription: altDescription?.trim() || undefined });
		}
		if (next.length > 0) {
			pendingUploads = [...pendingUploads, ...next];
		}
	}

	function handleRemovePending(idx: number) {
		pendingUploads = pendingUploads.filter((_, i) => i !== idx);
	}

	async function handleDeleteExisting(mediaId: string) {
		if (!editingKbId || !onDeleteExistingMedia) return;
		await onDeleteExistingMedia(editingKbId, mediaId);
		existingMedia = existingMedia.filter((m) => m.id !== mediaId);
	}

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		if (!title.trim() || !content.trim()) return;

		const finalCategory = isCustomCat
			? customCategory.trim() || 'Umum'
			: category.trim();

		isSaving = true;
		errorMessage = '';
		try {
			if (onSave) {
				await onSave(
					{
						title: title.trim(),
						category: finalCategory,
						content: content.trim(),
						is_internal: isInternal,
						send_as_separate_bubble: isInternal ? false : sendAsSeparateBubble,
						visibility_scope: visibilityScope,
						sub_persona_ids: visibilityScope === 'sub_persona_only' ? subPersonaIds : []
					},
					pendingUploads
				);
			}
			onClose?.();
		} catch (err: any) {
			errorMessage = err.message || 'Gagal menyimpan entri.';
		} finally {
			isSaving = false;
		}
	}
</script>

{#if isOpen}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
		role="dialog"
		aria-modal="true"
	>
		<div class="w-full max-w-lg bg-white rounded-2xl border border-[#E5E5DF] p-6 space-y-5 shadow-xl">
			<!-- Header -->
			<div class="flex items-center justify-between pb-3 border-b border-[#E5E5DF]">
				<h3 class="text-base sm:text-lg font-inter font-medium text-[#1F2421]">
					{initialTitle ? 'Edit Entri Pengetahuan' : 'Tambah Entri Pengetahuan Baru'}
				</h3>
				<button
					type="button"
					onclick={onClose}
					disabled={isSaving}
					aria-label="Tutup modal"
					title="Tutup"
					class="text-[#8A918C] hover:text-[#1F2421] p-1 rounded-lg hover:bg-gray-100 cursor-pointer"
				>
					<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<line x1="18" y1="6" x2="6" y2="18" />
						<line x1="6" y1="6" x2="18" y2="18" />
					</svg>
				</button>
			</div>

			{#if errorMessage}
				<div class="p-3 bg-red-50 border border-red-200 text-red-600 rounded-xl text-xs font-inter">
					{errorMessage}
				</div>
			{/if}

			<!-- Form -->
			<form onsubmit={handleSubmit} class="space-y-4 text-xs font-inter">
				<!-- Title / Question -->
				<div class="space-y-1.5">
					<label for="entry-title" class="block font-medium text-[#1F2421]">
						Judul / Pertanyaan
					</label>
					<input
						id="entry-title"
						type="text"
						bind:value={title}
						required
						placeholder="Contoh: Jam buka warung"
						class="w-full px-3.5 py-2.5 bg-white border border-[#E5E5DF] rounded-xl text-xs sm:text-sm font-inter text-[#1F2421] focus:outline-none focus:ring-1 focus:ring-[#1D5E37]"
					/>
				</div>

				<!-- Category -->
				<div class="space-y-1.5">
					<label for="entry-category" class="block font-medium text-[#1F2421]">
						Kategori
					</label>
					<select
						id="entry-category"
						value={category}
						onchange={handleCategoryChange}
						class="w-full px-3.5 py-2.5 bg-white border border-[#E5E5DF] rounded-xl text-xs sm:text-sm font-inter text-[#1F2421] focus:outline-none"
					>
						{#each availableCategories as cat}
							<option value={cat}>{cat}</option>
						{/each}
						<option value="Lainnya">+ Buat Kategori Baru...</option>
					</select>
					{#if isCustomCat}
						<input
							type="text"
							bind:value={customCategory}
							required
							placeholder="Tuliskan nama kategori baru..."
							class="w-full mt-2 px-3.5 py-2 bg-white border border-[#1D5E37] rounded-xl text-xs font-inter text-[#1F2421] focus:outline-none"
						/>
					{/if}
				</div>

				<!-- Content / Answer -->
				<div class="space-y-1.5">
					<label for="entry-content" class="block font-medium text-[#1F2421]">
						Jawaban / Detail Info
					</label>
					<textarea
						id="entry-content"
						rows="4"
						bind:value={content}
						required
						placeholder="Tuliskan jawaban yang benar untuk dipakai bot menjawab pembeli..."
						class="w-full px-3.5 py-2.5 bg-white border border-[#E5E5DF] rounded-xl text-xs sm:text-sm font-inter text-[#1F2421] focus:outline-none focus:ring-1 focus:ring-[#1D5E37]"
					></textarea>
				</div>

				<!-- Optional Photo Attachment -->
				<EntryMediaUploader
					kbId={editingKbId}
					{existingMedia}
					{pendingUploads}
					disabled={isSaving}
					onAddFiles={handleAddMediaFiles}
					onRemovePending={handleRemovePending}
					onDeleteExisting={handleDeleteExisting}
				/>

				<!-- Internal / Confidential Toggle -->
				<div class="flex items-start gap-2.5 p-3 rounded-xl bg-gray-50 border border-[#E5E5DF]">
					<input
						id="entry-internal"
						type="checkbox"
						bind:checked={isInternal}
						class="mt-0.5 h-4 w-4 rounded border-[#D1D5DB] text-[#1D5E37] focus:ring-[#1D5E37] cursor-pointer"
					/>
					<label for="entry-internal" class="text-xs font-inter text-[#374151] cursor-pointer">
						<span class="font-medium text-[#1F2421]">Hanya untuk Asisten Bisnis (Internal / Rahasia)</span>
						<p class="text-[11px] text-[#6B726D] leading-snug mt-0.5">
							Jika dicentang, bot toko tidak akan memberikan jawaban ini ke pelanggan umum (hanya dipakai saat berkonsultasi dengan Owner).
						</p>
					</label>
				</div>

				<!-- Separate Chat Bubble Toggle (for Templates / Forms / QRIS) -->
				<div class="flex items-start gap-2.5 p-3 rounded-xl border transition-opacity {isInternal ? 'bg-gray-50/60 border-[#E5E5DF] opacity-55' : 'bg-[#EEF5F0] border-[#D1E0D3]'}">
					<input
						id="entry-separate-bubble"
						type="checkbox"
						bind:checked={sendAsSeparateBubble}
						disabled={isInternal}
						class="mt-0.5 h-4 w-4 rounded border-[#D1D5DB] text-[#1D5E37] focus:ring-[#1D5E37] cursor-pointer disabled:cursor-not-allowed"
					/>
					<label for="entry-separate-bubble" class="text-xs font-inter text-[#374151] {isInternal ? 'cursor-not-allowed' : 'cursor-pointer'}">
						<span class="inline-flex items-center gap-1.5 font-medium text-[#1F2421]">
							<svg class="w-3.5 h-3.5 text-[#1D5E37] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
								<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
								<path d="M8 9h8" />
								<path d="M8 13h5" />
							</svg>
							<span>Kirim sebagai Bubble Pesan Terpisah</span>
						</span>
						<p class="text-[11px] text-[#6B726D] leading-snug mt-0.5">
							Cocok untuk formulir pendaftaran, template pesan, atau instruksi QRIS agar terpisah dari kata pengantar admin dan mudah disalin pelanggan.
						</p>
					</label>
				</div>

				<KbScopeSelector
					{isInternal}
					{visibilityScope}
					selectedSubPersonaIds={subPersonaIds}
					onChangeScope={(sc) => (visibilityScope = sc)}
					onChangeSubIds={(ids) => (subPersonaIds = ids)}
				/>

				<!-- Action Buttons -->
				<div class="flex items-center justify-end gap-3 pt-3 border-t border-[#F3F3EE]">
					<button
						type="button"
						onclick={onClose}
						disabled={isSaving}
						class="px-4 py-2 text-xs sm:text-sm font-inter text-[#4B5563] bg-white border border-[#D1D5DB] rounded-xl hover:bg-[#FAF9F6] cursor-pointer"
					>
						Batal
					</button>
					<button
						type="submit"
						disabled={isSaving}
						class="px-4 py-2 text-xs sm:text-sm font-inter font-medium text-white bg-[#1D5E37] hover:bg-[#164A2B] disabled:opacity-50 rounded-xl cursor-pointer shadow-xs"
					>
						{isSaving ? 'Menyimpan...' : 'Simpan Entri'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
