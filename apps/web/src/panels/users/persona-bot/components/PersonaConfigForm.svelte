<script lang="ts">
	import { tick } from 'svelte';
	import MultiBubbleToggleCard from './MultiBubbleToggleCard.svelte';

	interface Props {
		role: 'assistant' | 'admin';
		botName: string;
		language: string;
		speakingStyles: string[];
		customRules: string[];
		isCustomRulesEnabled?: boolean;
		multiBubbleReplyEnabled?: boolean;
		isSaving?: boolean;
		onSave?: () => void;
	}

	let {
		role,
		botName = $bindable(''),
		language = $bindable(''),
		speakingStyles = $bindable([]),
		customRules = $bindable([]),
		isCustomRulesEnabled = $bindable(true),
		multiBubbleReplyEnabled = $bindable(true),
		isSaving = false,
		onSave
	}: Props = $props();

	let newStyleInput = $state('');
	let newRuleInput = $state('');
	let isSavedSuccess = $state(false);
	let editingStyleIndex = $state<number | null>(null);
	let editingStyleDraft = $state('');
	let styleEditEl = $state<HTMLInputElement | null>(null);
	let editingRuleIndex = $state<number | null>(null);
	let editingRuleDraft = $state('');
	let ruleEditEl = $state<HTMLTextAreaElement | null>(null);

	function addSpeakingStyle() {
		if (newStyleInput.trim()) {
			speakingStyles = [...speakingStyles, newStyleInput.trim()];
			newStyleInput = '';
		}
	}

	function removeSpeakingStyle(index: number) {
		if (editingStyleIndex === index) editingStyleIndex = null;
		speakingStyles = speakingStyles.filter((_, i) => i !== index);
	}

	async function startEditSpeakingStyle(index: number) {
		editingStyleIndex = index;
		editingStyleDraft = speakingStyles[index];
		await tick();
		styleEditEl?.focus();
	}

	function saveEditSpeakingStyle() {
		if (editingStyleIndex === null) return;
		const trimmed = editingStyleDraft.trim();
		if (trimmed) {
			speakingStyles[editingStyleIndex] = trimmed;
			speakingStyles = [...speakingStyles];
		}
		editingStyleIndex = null;
	}

	function cancelEditSpeakingStyle() {
		editingStyleIndex = null;
		editingStyleDraft = '';
	}

	function addCustomRule() {
		if (newRuleInput.trim()) {
			customRules = [...customRules, newRuleInput.trim()];
			newRuleInput = '';
		}
	}

	function removeCustomRule(index: number) {
		if (editingRuleIndex === index) editingRuleIndex = null;
		customRules = customRules.filter((_, i) => i !== index);
	}

	async function startEditCustomRule(index: number) {
		editingRuleIndex = index;
		editingRuleDraft = customRules[index];
		await tick();
		ruleEditEl?.focus();
	}

	function saveEditCustomRule() {
		if (editingRuleIndex === null) return;
		const trimmed = editingRuleDraft.trim();
		if (trimmed) {
			customRules[editingRuleIndex] = trimmed;
			customRules = [...customRules];
		}
		editingRuleIndex = null;
	}

	function cancelEditCustomRule() {
		editingRuleIndex = null;
		editingRuleDraft = '';
	}

	function handleSaveClick() {
		if (onSave) onSave();
		isSavedSuccess = true;
		setTimeout(() => {
			isSavedSuccess = false;
		}, 3000);
	}
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-6 shadow-xs">
	<!-- Card Title & Role Badge -->
	<div class="flex items-center justify-between pb-2 border-b border-[#F3F3EE]">
		<div class="flex items-center gap-2">
			{#if role === 'assistant'}
				<svg class="w-5 h-5 text-[#1D5E37] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
				<h2 class="text-base sm:text-lg font-inter font-medium text-[#1F2421]">
					Personalisasi Asisten Pemilik
				</h2>
			{:else}
				<svg class="w-5 h-5 text-[#1D5E37] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
				<h2 class="text-base sm:text-lg font-inter font-medium text-[#1F2421]">
					Personalisasi Admin Toko
				</h2>
			{/if}
		</div>
		<span class="text-[11px] font-inter px-2.5 py-1 rounded-full bg-gray-100 text-gray-700">
			{role === 'assistant' ? 'Internal Pemilik' : 'Publik Pelanggan'}
		</span>
	</div>

	<!-- Field 1: Nama Bot -->
	<div class="space-y-1.5">
		<label for={`bot-name-input-${role}`} class="block text-xs font-inter font-medium text-[#1F2421]">
			{role === 'assistant' ? 'Nama Bot Asisten' : 'Nama Bot Admin Toko'}
		</label>
		<input
			id={`bot-name-input-${role}`}
			type="text"
			bind:value={botName}
			placeholder={role === 'assistant' ? 'Contoh: Asisten Toko / Sari' : 'Contoh: Admin Toko Anda'}
			class="w-full px-3.5 py-2.5 bg-white border border-[#E5E5DF] rounded-xl text-xs sm:text-sm font-inter text-[#1F2421] focus:outline-none focus:ring-1 focus:ring-[#1D5E37]"
		/>
		<p class="text-[11px] font-inter text-[#6B726D]">
			{role === 'assistant'
				? 'Nama asisten yang menemani Anda mencatat operasional bisnis.'
				: 'Nama yang muncul saat pelanggan chat ke akun toko Anda.'}
		</p>
	</div>

	<!-- Field 2: Bahasa Balasan Bot -->
	<div class="space-y-1.5">
		<label for={`bot-language-input-${role}`} class="block text-xs font-inter font-medium text-[#1F2421]">
			Bahasa Balasan Bot
		</label>
		<input
			id={`bot-language-input-${role}`}
			type="text"
			bind:value={language}
			placeholder="Biarkan kosong untuk otomatis ikuti bahasa penanya"
			class="w-full px-3.5 py-2.5 bg-white border border-[#E5E5DF] rounded-xl text-xs sm:text-sm font-inter text-[#1F2421] focus:outline-none focus:ring-1 focus:ring-[#1D5E37]"
		/>
		<p class="text-[11px] font-inter text-[#6B726D]">
			Bebas diisi bahasa apa pun (misal: "Bahasa Indonesia santai", "Bahasa Jawa", "English") atau kosongkan untuk otomatis.
		</p>
	</div>

	<!-- Field 3: Gaya Bicara (Speaking Styles Chips) -->
	<div class="space-y-2.5">
		<span class="block text-xs font-inter font-medium text-[#1F2421]">
			Gaya Bicara Bot
		</span>

		<!-- Chips List -->
		<div class="flex flex-wrap gap-2">
			{#each speakingStyles as style, index}
				{#if editingStyleIndex === index}
					<div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border-2 border-[#5E9375] bg-white text-xs font-inter shadow-2xs">
						<input
							type="text"
							bind:this={styleEditEl}
							bind:value={editingStyleDraft}
							onkeydown={(e) => {
								if (e.key === 'Enter') {
									e.preventDefault();
									saveEditSpeakingStyle();
								} else if (e.key === 'Escape') {
									e.preventDefault();
									cancelEditSpeakingStyle();
								}
							}}
							class="w-28 sm:w-36 bg-transparent text-xs font-inter text-[#1F2421] border-0 outline-none focus:ring-0"
							aria-label="Ubah gaya bicara"
						/>
						<button
							type="button"
							onclick={saveEditSpeakingStyle}
							class="p-0.5 text-[#1D5E37] hover:text-[#0c5924] cursor-pointer shrink-0"
							title="Simpan"
							aria-label="Simpan gaya bicara"
						>
							<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12" /></svg>
						</button>
						<button
							type="button"
							onclick={cancelEditSpeakingStyle}
							class="p-0.5 text-gray-500 hover:text-gray-800 cursor-pointer shrink-0"
							title="Batal"
							aria-label="Batal ubah gaya bicara"
						>
							<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
						</button>
					</div>
				{:else}
					<div class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#5E9375] text-white text-xs font-inter shadow-2xs max-w-full">
						<span class="break-words min-w-0">{style}</span>
						<button
							type="button"
							onclick={() => startEditSpeakingStyle(index)}
							class="hover:opacity-75 p-0.5 cursor-pointer shrink-0"
							title="Ubah gaya bicara"
							aria-label="Ubah gaya bicara"
						>
							<svg class="w-3 h-3 text-white shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
						</button>
						<button
							type="button"
							onclick={() => removeSpeakingStyle(index)}
							class="hover:opacity-75 p-0.5 cursor-pointer shrink-0"
							title="Hapus gaya bicara"
							aria-label="Hapus gaya bicara"
						>
							<svg class="w-3 h-3 text-white shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
						</button>
					</div>
				{/if}
			{/each}
		</div>

		<!-- Add Input -->
		<div class="flex items-center gap-2 pt-1">
			<input
				type="text"
				bind:value={newStyleInput}
				placeholder="Tambah gaya bicara (misal: Solutif, Santai)..."
				onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSpeakingStyle(); } }}
				class="flex-1 px-3 py-2 bg-white border border-[#E5E5DF] rounded-xl text-xs font-inter text-[#1F2421] focus:outline-none focus:ring-1 focus:ring-[#1D5E37]"
			/>
			<button
				type="button"
				onclick={addSpeakingStyle}
				class="px-3.5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl text-xs font-inter font-medium transition-colors cursor-pointer"
			>
				Tambah
			</button>
		</div>
	</div>

	<!-- Field 4: Aturan Khusus (Custom Rules Chips) -->
	<div class="space-y-2.5">
		<div class="flex items-center justify-between">
			<span class="block text-xs font-inter font-medium text-[#1F2421]">
				Aturan Khusus
			</span>
			<label class="flex items-center gap-2 cursor-pointer text-[11px] text-[#6B726D]">
				<input
					type="checkbox"
					bind:checked={isCustomRulesEnabled}
					class="rounded border-gray-300 text-[#1D5E37] focus:ring-[#1D5E37]"
				/>
				<span>Aktifkan aturan</span>
			</label>
		</div>

		{#if isCustomRulesEnabled}
			<!-- Chips List -->
			<div class="flex flex-col gap-2">
				{#each customRules as rule, index}
					{#if editingRuleIndex === index}
						<div class="flex items-center gap-2 p-2 rounded-xl border-2 border-[#5E9375] bg-white text-xs font-inter text-gray-900">
							<textarea
								bind:this={ruleEditEl}
								bind:value={editingRuleDraft}
								rows={2}
								onkeydown={(e) => {
									if (e.key === 'Enter' && !e.shiftKey) {
										e.preventDefault();
										saveEditCustomRule();
									} else if (e.key === 'Escape') {
										e.preventDefault();
										cancelEditCustomRule();
									}
								}}
								class="flex-1 min-w-0 bg-transparent text-xs font-inter text-gray-900 border-0 outline-none focus:ring-0 resize-none leading-relaxed"
								aria-label="Ubah aturan khusus"
							></textarea>
							<div class="flex items-center gap-1 shrink-0">
								<button
									type="button"
									onclick={saveEditCustomRule}
									class="p-1.5 rounded-lg bg-[#5E9375] text-white hover:bg-[#52c847] cursor-pointer shrink-0"
									title="Simpan aturan"
									aria-label="Simpan aturan"
								>
									<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12" /></svg>
								</button>
								<button
									type="button"
									onclick={cancelEditCustomRule}
									class="p-1.5 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200 cursor-pointer shrink-0"
									title="Batal"
									aria-label="Batal ubah aturan"
								>
									<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
								</button>
							</div>
						</div>
					{:else}
						<div class="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-gray-200 bg-gray-50 text-xs font-inter text-gray-900">
							<span class="flex-1 min-w-0 break-words leading-relaxed">{rule}</span>
							<div class="flex items-center gap-1 shrink-0">
								<button
									type="button"
									onclick={() => startEditCustomRule(index)}
									class="p-1 hover:text-gray-900 text-gray-500 cursor-pointer shrink-0"
									title="Ubah aturan"
									aria-label="Ubah aturan"
								>
									<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
								</button>
								<button
									type="button"
									onclick={() => removeCustomRule(index)}
									class="p-1 hover:text-red-700 text-red-500 cursor-pointer shrink-0"
									title="Hapus aturan"
									aria-label="Hapus aturan"
								>
									<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
								</button>
							</div>
						</div>
					{/if}
				{/each}
			</div>

			<!-- Add Rule Input -->
			<div class="flex items-center gap-2 pt-1">
				<input
					type="text"
					bind:value={newRuleInput}
					placeholder={role === 'assistant' ? 'Contoh: Panggil saya Kak/Pak, dan selalu beri ringkasan singkat...' : 'Contoh: Jangan beri diskon tanpa konfirmasi...'}
					onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustomRule(); } }}
					class="flex-1 px-3 py-2 bg-white border border-[#E5E5DF] rounded-xl text-xs font-inter text-[#1F2421] focus:outline-none focus:ring-1 focus:ring-[#1D5E37]"
				/>
				<button
					type="button"
					onclick={addCustomRule}
					class="px-3.5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl text-xs font-inter font-medium transition-colors cursor-pointer"
				>
					Tambah
				</button>
			</div>
		{/if}
	</div>

	{#if role === 'admin'}
		<MultiBubbleToggleCard bind:enabled={multiBubbleReplyEnabled} />
	{/if}

	<!-- Submit Button & Live Feedback -->
	<div class="flex items-center gap-3 pt-2 border-t border-[#F3F3EE]">
		<button
			type="button"
			disabled={isSaving}
			onclick={handleSaveClick}
			class="px-5 py-2.5 text-xs sm:text-sm font-inter font-medium text-white bg-[#1D5E37] hover:bg-[#0c5924] transition-colors rounded-xl cursor-pointer shadow-xs disabled:opacity-50 inline-flex items-center gap-2"
		>
			{#if isSaving}
				<svg class="animate-spin h-3.5 w-3.5 text-white shrink-0" viewBox="0 0 24 24" fill="none"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path></svg>
				<span>Menyimpan &amp; Menyimulasikan...</span>
			{:else}
				<svg class="w-4 h-4 text-white shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
				<span>Simpan Persona</span>
			{/if}
		</button>
		{#if isSavedSuccess}
			<span class="text-xs font-inter text-[#1D5E37] inline-flex items-center gap-1.5 animate-pulse">
				<svg class="w-3.5 h-3.5 text-[#1D5E37] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
				<span>Persona berhasil disimpan &amp; pratinjau diperbarui!</span>
			</span>
		{/if}
	</div>
</div>
