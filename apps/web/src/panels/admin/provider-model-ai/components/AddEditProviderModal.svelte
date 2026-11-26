<script lang="ts">
	import {
		PROVIDER_TEMPLATES,
		type AdminAiProviderItem,
		type AiProviderDriverType,
		type ProviderTemplateOption,
		type UpsertAiProviderPayload
	} from '../provider-model-ai.types';

	interface Props {
		open: boolean;
		editingProvider: AdminAiProviderItem | null;
		saving?: boolean;
		errorMessage?: string | null;
		onClose: () => void;
		onSave: (payload: UpsertAiProviderPayload) => Promise<void> | void;
	}

	let {
		open,
		editingProvider,
		saving = false,
		errorMessage = null,
		onClose,
		onSave
	}: Props = $props();

	let providerCode = $state('');
	let displayName = $state('');
	let driverType = $state<AiProviderDriverType>('openrouter');
	let baseUrl = $state('https://openrouter.ai/api/v1');
	let apiKey = $state('');
	let extraHeadersText = $state('{}');
	let isActive = $state(true);
	let selectedTemplateNote = $state<string | null>(null);
	let localError = $state<string | null>(null);

	$effect(() => {
		if (!open) return;
		localError = null;
		apiKey = '';
		if (editingProvider) {
			providerCode = editingProvider.providerCode;
			displayName = editingProvider.displayName;
			driverType = editingProvider.driverType;
			baseUrl = editingProvider.baseUrl;
			extraHeadersText = JSON.stringify(editingProvider.extraHeaders || {}, null, 2);
			isActive = editingProvider.isActive;
			selectedTemplateNote = null;
		} else {
			applyTemplate(PROVIDER_TEMPLATES[0]);
			isActive = true;
		}
	});

	function applyTemplate(tpl: ProviderTemplateOption) {
		providerCode = tpl.providerCode;
		displayName = tpl.displayName;
		driverType = tpl.driverType;
		baseUrl = tpl.baseUrl;
		extraHeadersText = JSON.stringify(tpl.defaultHeaders, null, 2);
		selectedTemplateNote = `${tpl.note} Contoh model: ${tpl.exampleModels}`;
	}

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		localError = null;

		let parsedHeaders: Record<string, string> = {};
		const trimmedHeaders = extraHeadersText.trim();
		if (trimmedHeaders) {
			try {
				const parsed = JSON.parse(trimmedHeaders);
				if (typeof parsed !== 'object' || Array.isArray(parsed) || parsed === null) {
					localError = 'Extra Headers harus berupa objek JSON key-value (contoh: {"X-Title": "Meseid"}).';
					return;
				}
				parsedHeaders = parsed;
			} catch {
				localError = 'Format JSON Extra Headers tidak valid.';
				return;
			}
		}

		await onSave({
			id: editingProvider?.id,
			providerCode,
			displayName,
			driverType,
			baseUrl,
			apiKey: apiKey.trim() || undefined,
			extraHeaders: parsedHeaders,
			isActive
		});
	}
</script>

{#if open}
	<div class="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Form Provider AI">
		<button
			type="button"
			aria-label="Tutup modal provider"
			onclick={onClose}
			class="fixed inset-0 bg-black/35 backdrop-blur-[1px] cursor-pointer"
		></button>

		<div class="relative z-10 w-full max-w-xl bg-white rounded-2xl border border-[#E5E7EB] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
			<div class="px-5 py-4 border-b border-[#E5E7EB] bg-[#FAFAFA] flex items-center justify-between">
				<h2 class="text-sm font-intel font-semibold text-[#111111]">
					{editingProvider ? 'Edit Provider API AI' : 'Tambah Provider API AI'}
				</h2>
				<button type="button" onclick={onClose} title="Tutup" aria-label="Tutup modal" class="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#E5E7EB]/60 hover:text-[#111111] cursor-pointer">
					<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
				</button>
			</div>

			<form onsubmit={handleSubmit} class="p-5 overflow-y-auto space-y-4 text-xs font-inter">
				{#if !editingProvider}
					<div class="space-y-1.5">
						<div class="text-[11px] font-medium text-[#374151]">Template Provider Siap-Klik:</div>
						<div class="flex flex-wrap gap-1.5">
							{#each PROVIDER_TEMPLATES as tpl (tpl.key)}
								<button
									type="button"
									onclick={() => applyTemplate(tpl)}
									class="px-2.5 py-1 rounded-lg border text-[11px] transition-colors cursor-pointer {providerCode === tpl.providerCode
										? 'bg-[#0E6B2B] text-white border-[#0E6B2B] font-medium'
										: tpl.recommended
											? 'bg-[#E8F9E6]/70 text-[#0E6B2B] border-[#C6F0C2] hover:bg-[#E8F9E6]'
											: 'bg-white text-[#4B5563] border-[#E5E7EB] hover:bg-[#F9FAFB]'}"
								>
									{tpl.label}
								</button>
							{/each}
						</div>
						{#if selectedTemplateNote}
							<p class="text-[11px] text-[#4B5563] bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg px-3 py-2">
								{selectedTemplateNote}
							</p>
						{/if}
					</div>
				{/if}

				{#if localError || errorMessage}
					<div class="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-red-700">
						{localError || errorMessage}
					</div>
				{/if}

				<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
					<div>
						<label for="prov-code" class="block text-[11px] font-medium text-[#374151] mb-1">Kode Unik Provider *</label>
						<input
							id="prov-code"
							type="text"
							bind:value={providerCode}
							required
							placeholder="openrouter / gemini-direct / groq"
							class="w-full px-3 py-2 text-xs font-inter text-[#111827] placeholder:text-[#9CA3AF] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0E6B2B] focus:ring-2 focus:ring-[#0E6B2B]/15"
						/>
					</div>
					<div>
						<label for="prov-name" class="block text-[11px] font-medium text-[#374151] mb-1">Nama Tampilan *</label>
						<input
							id="prov-name"
							type="text"
							bind:value={displayName}
							required
							placeholder="OpenRouter Multi-Model"
							class="w-full px-3 py-2 text-xs font-inter text-[#111827] placeholder:text-[#9CA3AF] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0E6B2B] focus:ring-2 focus:ring-[#0E6B2B]/15"
						/>
					</div>
				</div>

				<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
					<div>
						<label for="prov-driver" class="block text-[11px] font-medium text-[#374151] mb-1">Tipe Driver *</label>
						<select
							id="prov-driver"
							bind:value={driverType}
							class="w-full px-3 py-2 text-xs font-inter text-[#111827] border border-[#D1D5DB] rounded-lg bg-white focus:outline-none focus:border-[#0E6B2B] focus:ring-2 focus:ring-[#0E6B2B]/15"
						>
							<option value="openrouter">OpenRouter</option>
							<option value="gemini_openai">Google Gemini Direct (OpenAI-Compat)</option>
							<option value="groq">Groq Cloud</option>
							<option value="qwen_dashscope">Alibaba DashScope (Qwen Direct)</option>
							<option value="huggingface_router">Hugging Face Router</option>
							<option value="vercel_gateway">Vercel AI Gateway</option>
							<option value="openai_compatible">Custom OpenAI-Compatible</option>
						</select>
					</div>
					<div>
						<label for="prov-url" class="block text-[11px] font-medium text-[#374151] mb-1">Base URL (tanpa /chat/completions) *</label>
						<input
							id="prov-url"
							type="url"
							bind:value={baseUrl}
							required
							placeholder="https://openrouter.ai/api/v1"
							class="w-full px-3 py-2 text-xs font-inter text-[#111827] placeholder:text-[#9CA3AF] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0E6B2B] focus:ring-2 focus:ring-[#0E6B2B]/15"
						/>
					</div>
				</div>

				<div>
					<label for="prov-key" class="block text-[11px] font-medium text-[#374151] mb-1">
						API Key {editingProvider ? '(Kosongkan jika tidak ingin mengganti key tersimpan)' : '(Opsional untuk Ollama lokal)'}
					</label>
					<input
						id="prov-key"
						type="password"
						bind:value={apiKey}
						autocomplete="new-password"
						placeholder={editingProvider?.apiKeyHint ? `Key aktif: ${editingProvider.apiKeyHint}` : 'sk-... / AIza... / gsk_... / hf_...'}
						class="w-full px-3 py-2 text-xs font-inter text-[#111827] placeholder:text-[#9CA3AF] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0E6B2B] focus:ring-2 focus:ring-[#0E6B2B]/15"
					/>
					<p class="text-[11px] text-[#6B7280] mt-1">
						Terenkripsi AES-256-GCM di PostgreSQL. Owner tidak pernah memiliki izin membaca tabel ini.
					</p>
				</div>

				<div>
					<label for="prov-headers" class="block text-[11px] font-medium text-[#374151] mb-1">Extra Headers (JSON opsional)</label>
					<textarea
						id="prov-headers"
						rows="3"
						bind:value={extraHeadersText}
						class="w-full px-3 py-2 font-mono text-[11px] leading-relaxed text-[#111827] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#0E6B2B] focus:ring-2 focus:ring-[#0E6B2B]/15"
					></textarea>
				</div>

				<label class="inline-flex items-center gap-2 cursor-pointer select-none">
					<input type="checkbox" bind:checked={isActive} class="rounded text-[#0E6B2B]" />
					<span class="text-[#111111] font-medium">Aktifkan provider ini</span>
				</label>

				<div class="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
					<button
						type="button"
						onclick={onClose}
						class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB] cursor-pointer"
					>
						<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
						<span>Batal</span>
					</button>
					<button
						type="submit"
						disabled={saving}
						class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0E6B2B] hover:bg-[#0B5522] text-white font-medium cursor-pointer disabled:opacity-50"
					>
						<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
						<span>{saving ? 'Menyimpan...' : editingProvider ? 'Simpan Perubahan' : 'Simpan Provider'}</span>
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
