<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { fly } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';

	export interface KnowledgeBaseItem {
		title: string;
		category: string;
		description: string;
		onlyAssistant: boolean;
	}

	interface KnowledgeBaseCard {
		id: string;
		title: string;
		category: string;
		description: string;
		onlyAssistant: boolean;
	}

	interface Props {
		initialItems?: KnowledgeBaseItem[];
		onBack: () => void;
		onNext: () => void;
		onSubmitDraft: (items: KnowledgeBaseItem[]) => void;
	}

	let {
		initialItems = [],
		onBack,
		onNext,
		onSubmitDraft
	}: Props = $props();

	// Mode layar: 'intro' (Overview-4.png) atau 'form' (Overview-4-kb-forms.png)
	let viewMode = $state<'intro' | 'form'>('intro');
	let subDirection = $state<1 | -1>(1);

	// Daftar kotak form Knowledge Base (dapat bertambah / berkurang secara dinamis)
	let cards = $state<KnowledgeBaseCard[]>([]);
	let submitFeedback = $state(false);
	let hasSynced = false;

	// Validasi: minimal ada 1 kartu yang memiliki judul dan deskripsi/kategori
	let isValid = $derived(
		cards.some(
			(c) =>
				c.title.trim().length > 0 &&
				(c.description.trim().length > 0 || c.category.trim().length > 0)
		)
	);

	onMount(() => {
		if (initialItems.length > 0) {
			cards = initialItems.map((item, idx) => ({
				id: `kb-card-${idx + 1}-${Date.now()}`,
				title: item.title || '',
				category: item.category || '',
				description: item.description || '',
				onlyAssistant: item.onlyAssistant ?? true
			}));
			hasSynced = true;
		} else {
			// Mulai dengan 1 kotak form awal jika belum ada data
			cards = [
				{
					id: `kb-card-1-${Date.now()}`,
					title: '',
					category: '',
					description: '',
					onlyAssistant: true
				}
			];
		}
	});

	$effect(() => {
		if (hasSynced || initialItems.length === 0) return;
		const shouldHydrate = untrack(
			() =>
				cards.length === 0 ||
				(cards.length === 1 && !cards[0]?.title && !cards[0]?.category && !cards[0]?.description)
		);
		if (shouldHydrate) {
			cards = initialItems.map((item, idx) => ({
				id: `kb-card-${idx + 1}-${Date.now()}`,
				title: item.title || '',
				category: item.category || '',
				description: item.description || '',
				onlyAssistant: item.onlyAssistant ?? true
			}));
			hasSynced = true;
		}
	});

	// Tambah kotak form baru
	function handleAddCard() {
		const newCard: KnowledgeBaseCard = {
			id: `kb-card-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
			title: '',
			category: '',
			description: '',
			onlyAssistant: true
		};
		cards = [...cards, newCard];
		triggerDraftSave();
	}

	// Hapus kotak form (hanya jika ada 2 kotak atau lebih)
	function handleRemoveCard(index: number) {
		if (cards.length >= 2) {
			cards = cards.filter((_, i) => i !== index);
			triggerDraftSave();
		}
	}

	function triggerDraftSave() {
		hasSynced = true;
		const validItems: KnowledgeBaseItem[] = cards.map((c) => ({
			title: c.title.trim(),
			category: c.category.trim(),
			description: c.description.trim(),
			onlyAssistant: c.onlyAssistant
		}));
		onSubmitDraft(validItems);
	}

	function handleSubmit() {
		if (!isValid) return;
		triggerDraftSave();
		submitFeedback = true;
		setTimeout(() => {
			submitFeedback = false;
		}, 2000);
	}

	function handleNext() {
		if (!isValid) return;
		triggerDraftSave();
		onNext();
	}

	function handleBack() {
		if (viewMode === 'form') {
			subDirection = -1;
			viewMode = 'intro';
		} else {
			onBack();
		}
	}
</script>

<div class="flex flex-col items-center justify-center w-full max-w-2xl mx-auto py-2 sm:py-6 select-none font-inter overflow-hidden">
	{#key viewMode}
		<div
			in:fly={{ x: subDirection * 40, duration: 280, easing: cubicOut }}
			class="flex flex-col items-center justify-center w-full"
		>
			{#if viewMode === 'intro'}
				<!-- Screen A: Intro Screen (Matching Overview-4.png) -->
				<div class="flex flex-col items-center justify-center w-full">
					<!-- Hero Illustration (Robot reading news with ?) -->
					<div class="flex items-center justify-center w-full mb-8 sm:mb-12">
						<img
							src="/svg/overview/overview-4-ai-reads.svg"
							alt="AI Reads KB"
							class="w-64 sm:w-80 md:w-[360px] h-auto object-contain pointer-events-none select-none"
						/>
					</div>

					<!-- Title -->
					<h1 class="text-2xl sm:text-3xl md:text-[32px] font-inter text-[#1F2421] font-normal text-center mb-12 sm:mb-16 tracking-tight leading-relaxed">
						Kenalkan Bisnis Anda<br />
						kepada AI
					</h1>

					<!-- Navigation Controls ("← Kembali   Lanjutkan →") -->
					<div class="flex items-center justify-center gap-10 text-sm sm:text-base font-inter">
						<button
							type="button"
							onclick={onBack}
							class="text-[#1F2421] hover:text-[#1D5E37] transition-colors cursor-pointer select-none"
						>
							&larr; Kembali
						</button>
						<button
							type="button"
							onclick={() => {
								subDirection = 1;
								viewMode = 'form';
							}}
							class="text-[#1F2421] hover:text-[#1D5E37] transition-colors cursor-pointer select-none"
						>
							Lanjutkan &rarr;
						</button>
					</div>
				</div>
			{:else}
				<!-- Screen B: Knowledge Base Form -->
				<div class="flex flex-col items-center justify-center w-full">
			<!-- Title -->
			<h1 class="text-2xl sm:text-3xl md:text-[32px] font-inter text-[#1F2421] font-normal text-center mb-6 sm:mb-8 tracking-tight">
				Basis Pengetahuan AI
			</h1>

			<!-- Form Cards List (Bisa bertambah jika klik Tambah Topik +) -->
			<div class="w-full max-w-lg sm:max-w-xl px-2 sm:px-0 mb-6 sm:mb-8 space-y-6">
				{#each cards as card, index (card.id)}
					<div
						class="relative w-full rounded-2xl border border-neutral-200 bg-white p-5 sm:p-7 shadow-xs animate-in fade-in duration-200"
					>
						<!-- Trash Bin Icon (Hanya tampil jika ada 2 kotak atau lebih) -->
						{#if cards.length >= 2}
							<button
								type="button"
								onclick={() => handleRemoveCard(index)}
								class="absolute top-4 right-4 sm:top-5 sm:right-5 p-1.5 rounded-lg text-neutral-400 hover:text-[#EF4444] hover:bg-red-50 transition-colors cursor-pointer select-none"
								title="Hapus topik ini"
								aria-label="Hapus topik ini"
							>
								<svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
									<polyline points="3 6 5 6 21 6" />
									<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
									<line x1="10" y1="11" x2="10" y2="17" />
									<line x1="14" y1="11" x2="14" y2="17" />
								</svg>
							</button>
						{/if}

						<!-- Field 1: Judul / Topik -->
						<div class="mb-5">
							<label
								for={`kb-title-${card.id}`}
								class="block text-sm sm:text-base font-inter text-[#1F2421] mb-2 font-normal"
							>
								Judul / Topik
							</label>
							<div
								class="flex items-center w-full rounded-2xl border border-neutral-300 bg-white px-5 py-3.5 shadow-xs transition-all focus-within:border-[#5E9375] focus-within:ring-2 focus-within:ring-[#5E9375]/20"
							>
								<input
									id={`kb-title-${card.id}`}
									type="text"
									bind:value={card.title}
									oninput={triggerDraftSave}
									placeholder="Contoh: Daftar Menu, Jam Operasional, Kebijakan Retur..."
									class="w-full bg-transparent text-sm sm:text-base font-inter text-[#1F2421] placeholder:text-neutral-400 border-0 border-none outline-none focus:outline-none focus:ring-0 focus:border-transparent"
								/>
							</div>
						</div>

						<!-- Field 2: Kategori -->
						<div class="mb-5">
							<label
								for={`kb-category-${card.id}`}
								class="block text-sm sm:text-base font-inter text-[#1F2421] mb-2 font-normal"
							>
								Kategori
							</label>
							<div
								class="flex items-center w-full rounded-2xl border border-neutral-300 bg-white px-5 py-3.5 shadow-xs transition-all focus-within:border-[#5E9375] focus-within:ring-2 focus-within:ring-[#5E9375]/20"
							>
								<input
									id={`kb-category-${card.id}`}
									type="text"
									bind:value={card.category}
									oninput={triggerDraftSave}
									placeholder="Contoh: Produk, Layanan, FAQ..."
									class="w-full bg-transparent text-sm sm:text-base font-inter text-[#1F2421] placeholder:text-neutral-400 border-0 border-none outline-none focus:outline-none focus:ring-0 focus:border-transparent"
								/>
							</div>
						</div>

						<!-- Field 3: Deskripsi / Informasi Lengkap -->
						<div class="mb-6">
							<label
								for={`kb-description-${card.id}`}
								class="block text-sm sm:text-base font-inter text-[#1F2421] mb-2 font-normal"
							>
								Deskripsi / Informasi Lengkap
							</label>
							<div
								class="w-full rounded-2xl border border-neutral-300 bg-white px-5 py-4 shadow-xs transition-all focus-within:border-[#5E9375] focus-within:ring-2 focus-within:ring-[#5E9375]/20"
							>
								<textarea
									id={`kb-description-${card.id}`}
									bind:value={card.description}
									oninput={triggerDraftSave}
									placeholder="Tuliskan detail informasi, harga, atau aturan yang perlu diketahui AI..."
									rows="4"
									class="w-full bg-transparent text-sm sm:text-base font-inter text-[#1F2421] placeholder:text-neutral-400 border-0 border-none outline-none focus:outline-none focus:ring-0 focus:border-transparent resize-none"
								></textarea>
							</div>
						</div>

						<!-- Bottom Row Inside Card: Khusus Asisten Internal & Tambah Topik + Button -->
						<div class="flex items-center justify-between pt-2 gap-3">
							<div
								class="flex items-center gap-2 cursor-pointer text-sm sm:text-base font-inter text-[#1F2421]"
								onclick={() => {
									card.onlyAssistant = !card.onlyAssistant;
									triggerDraftSave();
								}}
								onkeydown={(e) => {
									if (e.key === ' ') {
										card.onlyAssistant = !card.onlyAssistant;
										triggerDraftSave();
									}
								}}
								tabindex="0"
								role="checkbox"
								aria-checked={card.onlyAssistant}
							>
								<span>Khusus Asisten Internal (Rahasia Pemilik)</span>
								<span
									class="w-5 h-5 rounded-xs border border-neutral-400 flex items-center justify-center bg-white select-none shrink-0"
								>
									{#if card.onlyAssistant}
										<svg class="w-3.5 h-3.5 text-[#1F2421]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
											<polyline points="20 6 9 17 4 12" />
										</svg>
									{/if}
								</span>
							</div>

							<!-- Add + Button (Menambahkan kotak form baru) -->
							<button
								type="button"
								onclick={handleAddCard}
								class="px-5 py-2.5 rounded-full bg-[#5E9375] hover:bg-[#52c847] text-white text-sm sm:text-base font-inter shadow-xs hover:shadow-md transition-all active:scale-95 cursor-pointer shrink-0"
								title="Tambah kartu topik baru"
							>
								Tambah +
							</button>
						</div>
					</div>
				{/each}
			</div>

			<!-- Submit Button Below Card -->
			<div class="flex flex-col items-center mb-6">
				<button
					type="button"
					onclick={handleSubmit}
					disabled={!isValid}
					class="px-12 py-3 rounded-full text-white text-base font-inter transition-all {isValid ? 'bg-[#5E9375] hover:bg-[#52c847] shadow-xs hover:shadow-md active:scale-95 cursor-pointer' : 'bg-neutral-300 cursor-not-allowed'}"
					title={isValid ? 'Simpan draf' : 'Masukkan minimal 1 topik beserta deskripsi atau kategori'}
				>
					Simpan Draf
				</button>
				{#if submitFeedback}
					<span class="inline-flex items-center gap-1 text-xs text-[#1D5E37] mt-2 animate-in fade-in duration-150">
						<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<polyline points="20 6 9 17 4 12" />
						</svg>
						Draf basis pengetahuan tersimpan ({cards.length} topik)
					</span>
				{/if}
			</div>

			<!-- Navigation Controls ("← Kembali   Lanjutkan →") -->
			<div class="flex items-center justify-center gap-10 text-sm sm:text-base font-inter">
				<button
					type="button"
					onclick={handleBack}
					class="text-[#1F2421] hover:text-[#1D5E37] transition-colors cursor-pointer select-none"
				>
					&larr; Kembali
				</button>
				<button
					type="button"
					onclick={handleNext}
					disabled={!isValid}
					class="transition-colors select-none {isValid ? 'text-[#1F2421] hover:text-[#1D5E37] cursor-pointer' : 'text-neutral-300 cursor-not-allowed'}"
					title={isValid ? 'Lanjutkan' : 'Masukkan minimal 1 topik beserta deskripsi atau kategori'}
				>
					Lanjutkan &rarr;
				</button>
			</div>

			{#if !isValid}
				<p class="text-xs text-neutral-400 mt-3 text-center select-none">
					* Tambahkan minimal 1 topik pengetahuan (Judul serta Deskripsi/Kategori) untuk melanjutkan
				</p>
			{/if}
		</div>
	{/if}
	</div>
{/key}
</div>
