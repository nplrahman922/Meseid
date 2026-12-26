<script lang="ts">
	import { onMount } from 'svelte';
	import PersonalizeChipItem from './PersonalizeChipItem.svelte';

	interface Props {
		type: 'store' | 'assistant';
		initialBotName?: string;
		initialSpeakingStyles?: string[];
		initialCustomRules?: string[];
		initialLanguage?: string;
		showSubmitButton?: boolean;
		onBack: () => void;
		onNext: () => void;
		onSubmitDraft: (data: {
			botName: string;
			speakingStyles: string[];
			customRules: string[];
			language: string;
		}) => void;
	}

	let {
		type,
		initialBotName = '',
		initialSpeakingStyles = ['Ramah', 'Informatif'],
		initialCustomRules = [],
		initialLanguage = '',
		showSubmitButton = true,
		onBack,
		onNext,
		onSubmitDraft
	}: Props = $props();

	// State internal form
	let botName = $state('');
	let speakingStyles = $state<string[]>([]);
	let customRules = $state<string[]>([]);
	let isCustomRulesEnabled = $state(true);
	let language = $state('');

	// Input penambah baru
	let newStyleInput = $state('');
	let newRuleInput = $state('');

	// Validasi: botName harus diisi dan minimal terdapat 1 speaking style
	let isValid = $derived(botName.trim().length > 0 && speakingStyles.length > 0);

	// Feedback submit
	let submitFeedback = $state(false);

	let hasSynced = false;

	onMount(() => {
		if (initialBotName) {
			botName = initialBotName;
			hasSynced = true;
		}
		if (initialLanguage && initialLanguage.trim().toLowerCase() !== 'auto') {
			language = initialLanguage.trim();
		} else {
			language = '';
		}
		speakingStyles = initialSpeakingStyles.length > 0
			? [...initialSpeakingStyles]
			: ['Ramah', 'Informatif'];
		customRules = initialCustomRules.length > 0
			? [...initialCustomRules]
			: [];
	});

	$effect(() => {
		if (!hasSynced && initialBotName) {
			botName = initialBotName;
			if (initialLanguage && initialLanguage.trim().toLowerCase() !== 'auto') {
				language = initialLanguage.trim();
			} else {
				language = '';
			}
			if (initialSpeakingStyles && initialSpeakingStyles.length > 0) {
				speakingStyles = [...initialSpeakingStyles];
			}
			if (initialCustomRules && initialCustomRules.length > 0) {
				customRules = [...initialCustomRules];
			}
			hasSynced = true;
		}
	});

	// Tambah gaya bicara baru
	function addSpeakingStyle() {
		if (newStyleInput.trim()) {
			speakingStyles = [...speakingStyles, newStyleInput.trim()];
			newStyleInput = '';
			triggerDraftSave();
		}
	}

	// Hapus gaya bicara
	function removeSpeakingStyle(index: number) {
		speakingStyles = speakingStyles.filter((_, i) => i !== index);
		triggerDraftSave();
	}

	// Edit gaya bicara
	function updateSpeakingStyle(index: number, nextValue: string) {
		speakingStyles[index] = nextValue;
		speakingStyles = [...speakingStyles];
		triggerDraftSave();
	}

	// Tambah aturan kustom baru
	function addCustomRule() {
		if (newRuleInput.trim()) {
			customRules = [...customRules, newRuleInput.trim()];
			newRuleInput = '';
			triggerDraftSave();
		}
	}

	// Hapus aturan kustom
	function removeCustomRule(index: number) {
		customRules = customRules.filter((_, i) => i !== index);
		triggerDraftSave();
	}

	// Edit aturan kustom
	function updateCustomRule(index: number, nextValue: string) {
		customRules[index] = nextValue;
		customRules = [...customRules];
		triggerDraftSave();
	}

	function triggerDraftSave() {
		hasSynced = true;
		onSubmitDraft({
			botName: botName.trim(),
			speakingStyles,
			customRules: isCustomRulesEnabled ? customRules : [],
			language: language.trim() || 'auto'
		});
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
</script>

<div class="flex flex-col items-center justify-center w-full max-w-2xl mx-auto py-2 sm:py-6 select-none font-intel">
	<!-- Title -->
	<h1 class="text-2xl sm:text-3xl md:text-[32px] font-intel text-[#111111] font-normal text-center mb-8 sm:mb-10 tracking-tight">
		{type === 'store' ? 'Personalisasi Admin Toko' : 'Personalisasi Asisten Bisnis'}
	</h1>

	<!-- Top Input Pill: Nama Bot Admin / Nama Asisten -->
	<div class="w-full max-w-lg sm:max-w-xl px-2 sm:px-0 mb-6 sm:mb-8">
		<div class="flex items-center w-full rounded-2xl border border-neutral-300 bg-white px-6 py-4 shadow-xs transition-all focus-within:border-[#5FD068] focus-within:ring-2 focus-within:ring-[#5FD068]/20">
			<input
				type="text"
				bind:value={botName}
				oninput={triggerDraftSave}
				placeholder={type === 'store' ? 'Nama Bot Admin : ...' : 'Nama Asisten : ...'}
				class="w-full bg-transparent text-base sm:text-lg font-intel text-[#111111] placeholder:text-neutral-500 border-0 border-none outline-none focus:outline-none focus:ring-0 focus:border-transparent"
			/>
		</div>
	</div>

	<!-- Input Pill: Bahasa Balasan Bot (Free-Form) -->
	<div class="w-full max-w-lg sm:max-w-xl px-2 sm:px-0 mb-6 sm:mb-8">
		<div class="flex flex-col gap-1.5 w-full">
			<div class="flex items-center w-full rounded-2xl border border-neutral-300 bg-white px-6 py-4 shadow-xs transition-all focus-within:border-[#5FD068] focus-within:ring-2 focus-within:ring-[#5FD068]/20">
				<input
					type="text"
					bind:value={language}
					oninput={triggerDraftSave}
					placeholder="Bahasa Balasan Bot : ... (Kosongkan untuk deteksi otomatis)"
					class="w-full bg-transparent text-sm sm:text-base font-intel text-[#111111] placeholder:text-neutral-500 border-0 border-none outline-none focus:outline-none focus:ring-0 focus:border-transparent"
				/>
			</div>
			<p class="text-xs text-neutral-400 px-3 font-intel">
				* Bebas diisi bahasa/gaya tutur apa pun (misal: "Bahasa Jepang", "Campur gaya Jaksel", "English") atau kosongkan untuk otomatis ikuti penanya.
			</p>
		</div>
	</div>

	<!-- Card 1: Pilih Gaya Bicara Bot -->
	<div class="w-full max-w-lg sm:max-w-xl px-2 sm:px-0 mb-6 sm:mb-8">
		<div class="w-full rounded-2xl border border-neutral-200 bg-white p-5 sm:p-7 shadow-xs">
			<h2 class="text-base sm:text-lg font-intel text-[#111111] mb-5 tracking-tight font-normal">
				Pilih Gaya Bicara Bot
			</h2>

			<!-- Speaking Style Chips List -->
			<div class="flex flex-col gap-3.5 mb-5">
				{#each speakingStyles as style, index}
					<PersonalizeChipItem
						value={style}
						editTitle="Ubah gaya bicara"
						deleteTitle="Hapus gaya bicara"
						onUpdate={(next) => updateSpeakingStyle(index, next)}
						onRemove={() => removeSpeakingStyle(index)}
					/>
				{/each}
			</div>

			<!-- Add Style Pill Input -->
			<div class="relative flex items-center w-full rounded-2xl border border-neutral-300 bg-white px-5 py-3 mt-4 transition-all focus-within:border-[#5FD068] focus-within:ring-2 focus-within:ring-[#5FD068]/20">
				<input
					type="text"
					bind:value={newStyleInput}
					placeholder="Tambahkan gaya bicara bot (misal: Santai, Sopan)..."
					onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), addSpeakingStyle())}
					class="w-full bg-transparent text-sm sm:text-base font-intel text-[#111111] placeholder:text-neutral-400 border-0 border-none outline-none focus:outline-none focus:ring-0 focus:border-transparent pr-8"
				/>
				<button
					type="button"
					onclick={addSpeakingStyle}
					class="absolute right-5 text-xl font-intel text-neutral-500 hover:text-[#5FD068] transition-colors cursor-pointer"
					aria-label="Tambah gaya bicara"
				>
					+
				</button>
			</div>
		</div>
	</div>

	<!-- Checkbox Toggle: Tambah Aturan Khusus -->
	<div class="w-full max-w-lg sm:max-w-xl px-2 sm:px-0 mb-6 flex items-center justify-start">
		<div
			class="flex items-center gap-2.5 cursor-pointer text-base sm:text-lg font-intel text-[#111111]"
			onclick={() => (isCustomRulesEnabled = !isCustomRulesEnabled)}
			onkeydown={(e) => e.key === ' ' && (isCustomRulesEnabled = !isCustomRulesEnabled)}
			tabindex="0"
			role="checkbox"
			aria-checked={isCustomRulesEnabled}
		>
			<span>Tambah Aturan Khusus</span>
			<span class="w-5 h-5 rounded-xs border border-neutral-400 flex items-center justify-center text-xs font-bold bg-white select-none">
				{isCustomRulesEnabled ? '✓' : ''}
			</span>
		</div>
	</div>

	<!-- Card 2: Daftar Aturan Khusus (Visible when checked) -->
	{#if isCustomRulesEnabled}
		<div class="w-full max-w-lg sm:max-w-xl px-2 sm:px-0 mb-8 sm:mb-10 animate-in fade-in duration-150">
			<div class="w-full rounded-2xl border border-neutral-200 bg-white p-5 sm:p-7 shadow-xs">
				<h2 class="text-base sm:text-lg font-intel text-[#111111] mb-5 tracking-tight font-normal">
					Daftar Aturan Khusus
				</h2>

				<!-- Custom Rules Chips List -->
				<div class="flex flex-col gap-3.5 mb-5">
					{#each customRules as rule, index}
						<PersonalizeChipItem
							value={rule}
							multiline={true}
							editTitle="Ubah aturan khusus"
							deleteTitle="Hapus aturan khusus"
							onUpdate={(next) => updateCustomRule(index, next)}
							onRemove={() => removeCustomRule(index)}
						/>
					{/each}
				</div>

				<!-- Add Custom Rule Pill Input -->
				<div class="relative flex items-center w-full rounded-2xl border border-neutral-300 bg-white px-5 py-3 mt-4 transition-all focus-within:border-[#5FD068] focus-within:ring-2 focus-within:ring-[#5FD068]/20">
					<input
						type="text"
						bind:value={newRuleInput}
						placeholder="Tulis aturan khusus untuk bot Anda..."
						onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), addCustomRule())}
						class="w-full bg-transparent text-sm sm:text-base font-intel text-[#111111] placeholder:text-neutral-400 border-0 border-none outline-none focus:outline-none focus:ring-0 focus:border-transparent pr-8"
					/>
					<button
						type="button"
						onclick={addCustomRule}
						class="absolute right-5 text-xl font-intel text-neutral-500 hover:text-[#5FD068] transition-colors cursor-pointer"
						aria-label="Tambah aturan khusus"
					>
						+
					</button>
				</div>
			</div>
		</div>
	{/if}

	<!-- Submit Button -->
	{#if showSubmitButton}
		<div class="flex flex-col items-center mb-6">
			<button
				type="button"
				onclick={handleSubmit}
				disabled={!isValid}
				class="px-12 py-3 rounded-full text-white text-base font-intel transition-all {isValid ? 'bg-[#5FD068] hover:bg-[#52c847] shadow-xs hover:shadow-md active:scale-95 cursor-pointer' : 'bg-neutral-300 cursor-not-allowed'}"
				title={isValid ? 'Simpan draf' : 'Masukkan nama bot dan minimal 1 gaya bicara'}
			>
				Simpan Draf
			</button>
			{#if submitFeedback}
				<span class="text-xs text-[#1ED10E] mt-2 animate-in fade-in duration-150">
					Draf personalisasi tersimpan ✓
				</span>
			{/if}
		</div>
	{/if}

	<!-- Navigation Controls ("← Kembali   Lanjutkan →") -->
	<div class="flex items-center justify-center gap-10 text-sm sm:text-base font-intel">
		<button
			type="button"
			onclick={onBack}
			class="text-[#111111] hover:text-[#1ED10E] transition-colors cursor-pointer select-none"
		>
			&larr; Kembali
		</button>
		<button
			type="button"
			onclick={handleNext}
			disabled={!isValid}
			class="transition-colors select-none {isValid ? 'text-[#111111] hover:text-[#1ED10E] cursor-pointer' : 'text-neutral-300 cursor-not-allowed'}"
			title={isValid ? 'Lanjutkan' : 'Masukkan nama bot dan minimal 1 gaya bicara'}
		>
			Lanjutkan &rarr;
		</button>
	</div>

	{#if !isValid}
		<p class="text-xs text-neutral-400 mt-3 text-center select-none">
			{#if botName.trim().length === 0}
				* Masukkan nama bot untuk melanjutkan
			{:else}
				* Tambahkan minimal 1 gaya bicara untuk melanjutkan
			{/if}
		</p>
	{/if}
</div>

