<script lang="ts">
	import PresetModelDiscoveryBox from './PresetModelDiscoveryBox.svelte';
	import type {
		AdminAiPresetItem,
		AdminAiProviderItem,
		DiscoveredProviderModel,
		UpsertAdminPresetPayload
	} from '../provider-model-ai.types';

	interface Props {
		open: boolean;
		editingPreset: AdminAiPresetItem | null;
		providers: AdminAiProviderItem[];
		saving?: boolean;
		errorMessage?: string | null;
		onClose: () => void;
		onSave: (payload: UpsertAdminPresetPayload) => Promise<void> | void;
	}

	let {
		open,
		editingPreset,
		providers,
		saving = false,
		errorMessage = null,
		onClose,
		onSave
	}: Props = $props();

	let presetCode = $state('');
	let displayName = $state('');
	let badge = $state('Multimodal');
	let description = $state('');
	let tierRequired = $state<'free' | 'pro'>('free');
	let providerId = $state<string>('');
	let modelId = $state('');
	let fallbackModelId = $state('');
	let allowedPersonas = $state<'both' | 'assistant' | 'admin'>('both');
	let temperature = $state(0.2);
	let maxTokens = $state(4000);
	let maxInputTokens = $state(16000);
	let timeoutMs = $state(60000);
	let systemPromptStyle = $state<'strict_json' | 'plain_text_regex' | 'few_shot_markdown'>('strict_json');
	let stripThinkingTags = $state(false);
	let supportsVision = $state(false);
	let supportsAudio = $state(false);
	let supportsWebSearch = $state(false);
	let supportsReasoning = $state(true);
	let score = $state(95);
	let priorityOrder = $state(10);
	let isActive = $state(true);
	let priceInputPer1m = $state(0);
	let priceOutputPer1m = $state(0);

	$effect(() => {
		if (!open) return;
		if (editingPreset) {
			presetCode = editingPreset.presetCode;
			displayName = editingPreset.displayName;
			badge = editingPreset.badge;
			description = editingPreset.description;
			tierRequired = editingPreset.tierRequired;
			providerId = editingPreset.providerId || '';
			modelId = editingPreset.modelId;
			fallbackModelId = editingPreset.fallbackModelId || '';
			allowedPersonas = editingPreset.allowedPersonas;
			temperature = editingPreset.temperature;
			maxTokens = editingPreset.maxTokens;
			maxInputTokens = editingPreset.maxInputTokens;
			timeoutMs = editingPreset.timeoutMs;
			systemPromptStyle = editingPreset.systemPromptStyle;
			stripThinkingTags = editingPreset.stripThinkingTags;
			supportsVision = editingPreset.supportsVision;
			supportsAudio = editingPreset.supportsAudio;
			supportsWebSearch = editingPreset.supportsWebSearch;
			supportsReasoning = editingPreset.supportsReasoning;
			score = editingPreset.score;
			priorityOrder = editingPreset.priorityOrder;
			isActive = editingPreset.isActive;
			priceInputPer1m = editingPreset.priceInputPer1m;
			priceOutputPer1m = editingPreset.priceOutputPer1m;
		} else {
			presetCode = '';
			displayName = '';
			badge = 'Multimodal';
			description = 'Model AI terintegrasi untuk Asisten Owner & Admin Toko Meseid.';
			tierRequired = 'free';
			providerId = providers[0]?.id || '';
			modelId = '';
			fallbackModelId = '';
			allowedPersonas = 'both';
			temperature = 0.2;
			maxTokens = 4000;
			maxInputTokens = 16000;
			timeoutMs = 60000;
			systemPromptStyle = 'strict_json';
			stripThinkingTags = false;
			supportsVision = true;
			supportsAudio = false;
			supportsWebSearch = false;
			supportsReasoning = true;
			score = 95;
			priorityOrder = 10;
			isActive = true;
			priceInputPer1m = 0;
			priceOutputPer1m = 0;
		}
	});

	function selectDiscoveredModel(m: DiscoveredProviderModel, safeMaxTokens: number) {
		modelId = m.id;
		if (!displayName.trim()) {
			displayName = m.name.slice(0, 48);
		}
		if (!presetCode.trim()) {
			presetCode = m.id
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, '-')
				.replace(/^-+|-+$/g, '')
				.slice(0, 42);
		}
		if (m.supportsVisionHint !== undefined) supportsVision = m.supportsVisionHint;
		if (m.supportsAudioHint !== undefined) supportsAudio = m.supportsAudioHint;
		if (m.supportsReasoningHint !== undefined) {
			supportsReasoning = m.supportsReasoningHint;
			if (m.supportsReasoningHint) stripThinkingTags = true;
		}
		if (m.contextWindow) {
			maxInputTokens = Math.min(Math.max(4096, m.contextWindow), 128000);
		}
		maxTokens = safeMaxTokens;
		if (m.isFreeHint) {
			tierRequired = 'free';
			priceInputPer1m = 0;
			priceOutputPer1m = 0;
		} else if (tierRequired === 'pro') {
			if (m.priceInputPer1mHint !== undefined) priceInputPer1m = m.priceInputPer1mHint;
			if (m.priceOutputPer1mHint !== undefined) priceOutputPer1m = m.priceOutputPer1mHint;
		}
	}

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		await onSave({
			id: editingPreset?.id,
			presetCode,
			displayName,
			badge,
			description,
			tierRequired,
			providerId: providerId || null,
			modelId,
			fallbackModelId: fallbackModelId.trim() || null,
			allowedPersonas,
			temperature: Number(temperature),
			maxTokens: Number(maxTokens),
			maxInputTokens: Number(maxInputTokens),
			timeoutMs: Number(timeoutMs),
			systemPromptStyle,
			stripThinkingTags,
			supportsVision,
			supportsAudio,
			supportsWebSearch,
			supportsReasoning,
			score: Number(score),
			priorityOrder: Number(priorityOrder),
			isActive,
			priceInputPer1m: tierRequired === 'free' ? 0 : Number(priceInputPer1m),
			priceOutputPer1m: tierRequired === 'free' ? 0 : Number(priceOutputPer1m)
		});
	}
</script>

{#if open}
	<div class="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Form Preset Model AI">
		<button
			type="button"
			aria-label="Tutup modal preset"
			onclick={onClose}
			class="fixed inset-0 bg-black/35 backdrop-blur-[1px] cursor-pointer"
		></button>

		<div class="relative z-10 w-full max-w-2xl bg-white rounded-2xl border border-[#E5E7EB] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
			<div class="px-5 py-4 border-b border-[#E5E7EB] bg-[#FAFAFA] flex items-center justify-between">
				<h2 class="text-sm font-intel font-semibold text-[#111111]">
					{editingPreset ? `Edit Preset: ${editingPreset.displayName}` : 'Tambah Preset Model AI & Multimodal'}
				</h2>
				<button type="button" onclick={onClose} title="Tutup" aria-label="Tutup modal" class="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#E5E7EB]/60 hover:text-[#111111] cursor-pointer">
					<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
				</button>
			</div>

			<form onsubmit={handleSubmit} class="p-5 overflow-y-auto space-y-4 text-xs font-inter">
				{#if errorMessage}
					<div class="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-red-700">
						{errorMessage}
					</div>
				{/if}

				<PresetModelDiscoveryBox
					{providers}
					{providerId}
					{modelId}
					{tierRequired}
					onChangeProviderId={(val) => (providerId = val)}
					onChangeModelId={(val) => (modelId = val)}
					onSelectDiscovered={selectDiscoveredModel}
					onApplyRecommendedMaxTokens={(rec) => (maxTokens = rec)}
				/>

				<div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
					<div>
						<label for="preset-code" class="block text-[11px] font-medium text-[#374151] mb-1">Kode Preset *</label>
						<input id="preset-code" type="text" bind:value={presetCode} required class="w-full px-3 py-2 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0E6B2B]" />
					</div>
					<div>
						<label for="preset-name" class="block text-[11px] font-medium text-[#374151] mb-1">Nama Tampilan Owner *</label>
						<input id="preset-name" type="text" bind:value={displayName} required class="w-full px-3 py-2 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0E6B2B]" />
					</div>
					<div>
						<label for="preset-badge" class="block text-[11px] font-medium text-[#374151] mb-1">Label Badge</label>
						<input id="preset-badge" type="text" bind:value={badge} class="w-full px-3 py-2 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0E6B2B]" />
					</div>
				</div>

				<div>
					<label for="preset-desc" class="block text-[11px] font-medium text-[#374151] mb-1">Deskripsi untuk Owner</label>
					<textarea id="preset-desc" rows="2" bind:value={description} class="w-full px-3 py-2 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0E6B2B]"></textarea>
				</div>

				<div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
					<div>
						<label for="preset-tier" class="block text-[11px] font-medium text-[#374151] mb-1">Tier Akses *</label>
						<select id="preset-tier" bind:value={tierRequired} class="w-full px-3 py-2 text-xs font-inter text-[#111827] border border-[#D1D5DB] rounded-lg bg-white focus:outline-none focus:border-[#0E6B2B]">
							<option value="free">Gratis (Semua Owner)</option>
							<option value="pro">Pro (Saldo / Unlimited)</option>
						</select>
					</div>
					<div>
						<label for="preset-persona" class="block text-[11px] font-medium text-[#374151] mb-1">Target Persona</label>
						<select id="preset-persona" bind:value={allowedPersonas} class="w-full px-3 py-2 text-xs font-inter text-[#111827] border border-[#D1D5DB] rounded-lg bg-white focus:outline-none focus:border-[#0E6B2B]">
							<option value="both">Asisten Owner & Admin Toko</option>
							<option value="assistant">Khusus Asisten Owner</option>
							<option value="admin">Khusus Admin Toko</option>
						</select>
					</div>
					<div>
						<label for="preset-style" class="block text-[11px] font-medium text-[#374151] mb-1">Gaya System Prompt</label>
						<select id="preset-style" bind:value={systemPromptStyle} class="w-full px-3 py-2 text-xs font-inter text-[#111827] border border-[#D1D5DB] rounded-lg bg-white focus:outline-none focus:border-[#0E6B2B]">
							<option value="strict_json">strict_json (Rekomendasi)</option>
							<option value="few_shot_markdown">few_shot_markdown</option>
							<option value="plain_text_regex">plain_text_regex</option>
						</select>
					</div>
				</div>

				<div class="rounded-xl bg-[#F7FDF6] border border-[#C6F0C2] p-3.5 space-y-2">
					<div class="text-[11px] font-semibold text-[#0E6B2B] uppercase tracking-wider">
						Kapabilitas Multimodal & Pipeline
					</div>
					<div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
						<label class="inline-flex items-center gap-2 cursor-pointer">
							<input type="checkbox" bind:checked={supportsVision} />
							<span>Vision / Baca Foto (VLM)</span>
						</label>
						<label class="inline-flex items-center gap-2 cursor-pointer">
							<input type="checkbox" bind:checked={supportsAudio} />
							<span>Audio / Voice Note (LMM)</span>
						</label>
						<label class="inline-flex items-center gap-2 cursor-pointer">
							<input type="checkbox" bind:checked={supportsWebSearch} />
							<span>Pencarian Web</span>
						</label>
						<label class="inline-flex items-center gap-2 cursor-pointer">
							<input type="checkbox" bind:checked={supportsReasoning} />
							<span>Penalaran (Reasoning)</span>
						</label>
						<label class="inline-flex items-center gap-2 cursor-pointer">
							<input type="checkbox" bind:checked={stripThinkingTags} />
							<span>Bersihkan &lt;think&gt;</span>
						</label>
						<label class="inline-flex items-center gap-2 cursor-pointer">
							<input type="checkbox" bind:checked={isActive} />
							<span class="font-medium text-[#0E6B2B]">Aktif di Owner</span>
						</label>
					</div>
				</div>

				<div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
					<div>
						<label for="preset-max-tok" class="block text-[11px] font-medium text-[#374151] mb-1">Max Output Token</label>
						<input id="preset-max-tok" type="number" min="256" max="65536" bind:value={maxTokens} class="w-full px-2.5 py-1.5 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0E6B2B]" />
					</div>
					<div>
						<label for="preset-max-in" class="block text-[11px] font-medium text-[#374151] mb-1">Max Input Token</label>
						<input id="preset-max-in" type="number" min="512" max="2000000" bind:value={maxInputTokens} class="w-full px-2.5 py-1.5 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0E6B2B]" />
					</div>
					<div>
						<label for="preset-temp" class="block text-[11px] font-medium text-[#374151] mb-1">Temperature</label>
						<input id="preset-temp" type="number" step="0.05" min="0" max="1" bind:value={temperature} class="w-full px-2.5 py-1.5 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0E6B2B]" />
					</div>
					<div>
						<label for="preset-timeout" class="block text-[11px] font-medium text-[#374151] mb-1">Timeout (ms)</label>
						<input id="preset-timeout" type="number" step="1000" min="5000" max="120000" bind:value={timeoutMs} class="w-full px-2.5 py-1.5 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0E6B2B]" />
					</div>
				</div>

				<div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
					<div>
						<label for="preset-pin" class="block text-[11px] font-medium text-[#374151] mb-1">Tarif Input ($/1M)</label>
						<input id="preset-pin" type="number" step="0.0001" min="0" disabled={tierRequired === 'free'} bind:value={priceInputPer1m} class="w-full px-2.5 py-1.5 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-lg disabled:bg-[#F3F4F6] disabled:text-[#6B7280] focus:outline-none focus:border-[#0E6B2B]" />
					</div>
					<div>
						<label for="preset-pout" class="block text-[11px] font-medium text-[#374151] mb-1">Tarif Output ($/1M)</label>
						<input id="preset-pout" type="number" step="0.0001" min="0" disabled={tierRequired === 'free'} bind:value={priceOutputPer1m} class="w-full px-2.5 py-1.5 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-lg disabled:bg-[#F3F4F6] disabled:text-[#6B7280] focus:outline-none focus:border-[#0E6B2B]" />
					</div>
					<div>
						<label for="preset-prio" class="block text-[11px] font-medium text-[#374151] mb-1">Urutan Prioritas</label>
						<input id="preset-prio" type="number" min="1" max="999" bind:value={priorityOrder} class="w-full px-2.5 py-1.5 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0E6B2B]" />
					</div>
					<div>
						<label for="preset-fb" class="block text-[11px] font-medium text-[#374151] mb-1">Fallback Model ID</label>
						<input id="preset-fb" type="text" bind:value={fallbackModelId} placeholder="Opsional" class="w-full px-2.5 py-1.5 text-xs font-inter text-[#111827] placeholder:text-[#9CA3AF] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0E6B2B]" />
					</div>
				</div>

				<div class="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
					<button type="button" onclick={onClose} class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB] cursor-pointer">
						<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
						<span>Batal</span>
					</button>
					<button type="submit" disabled={saving} class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0E6B2B] hover:bg-[#0B5522] text-white font-medium cursor-pointer disabled:opacity-50">
						<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
						<span>{saving ? 'Menyimpan...' : editingPreset ? 'Simpan Preset' : 'Tambah Preset'}</span>
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
