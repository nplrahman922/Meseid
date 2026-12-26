<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { subscribeDomains } from '../../../lib/realtime/refresh-store';
	import AiProvidersSection from './components/AiProvidersSection.svelte';
	import AddEditProviderModal from './components/AddEditProviderModal.svelte';
	import AiPresetsCatalogCard from './components/AiPresetsCatalogCard.svelte';
	import AddEditModelPresetModal from './components/AddEditModelPresetModal.svelte';
	import CopilotPlatformConfigCard from './components/CopilotPlatformConfigCard.svelte';
	import {
		deleteAdminPreset,
		deleteAiProvider,
		fetchAdminPresets,
		fetchAiProviders,
		saveAdminPreset,
		saveAiProvider,
		testAdminPresetSandbox,
		testAiProviderConnection,
		toggleAdminPreset,
		toggleAiProvider
	} from './provider-model-ai-api.service';
	import type {
		AdminAiPresetItem,
		AdminAiProviderItem,
		PresetSandboxTestResult,
		UpsertAdminPresetPayload,
		UpsertAiProviderPayload
	} from './provider-model-ai.types';

	interface Props {
		refreshSignal?: number;
	}

	let { refreshSignal = 0 }: Props = $props();

	let providers = $state<AdminAiProviderItem[]>([]);
	let defaultEnvGateway = $state<{
		baseUrl: string;
		hasApiKey: boolean;
		apiKeyHint: string | null;
	} | null>(null);
	let presets = $state<AdminAiPresetItem[]>([]);

	let loading = $state(true);
	let notice = $state<{ type: 'success' | 'error'; text: string } | null>(null);

	let providerModalOpen = $state(false);
	let editingProvider = $state<AdminAiProviderItem | null>(null);
	let savingProvider = $state(false);
	let providerModalError = $state<string | null>(null);
	let testingProviderId = $state<string | null>(null);

	let presetModalOpen = $state(false);
	let editingPreset = $state<AdminAiPresetItem | null>(null);
	let savingPreset = $state(false);
	let presetModalError = $state<string | null>(null);
	let testingPresetId = $state<string | null>(null);
	let applyingSandboxFix = $state(false);
	let sandboxResult = $state<PresetSandboxTestResult | null>(null);

	let lastHandledSignal = untrack(() => refreshSignal);

	async function loadAll(options?: { silent?: boolean }) {
		if (!options?.silent) loading = true;
		try {
			const [provRes, presetRes] = await Promise.all([fetchAiProviders(), fetchAdminPresets()]);
			providers = provRes.providers;
			defaultEnvGateway = provRes.defaultEnvGateway;
			presets = presetRes;
		} catch (err: any) {
			if (!options?.silent) {
				notice = { type: 'error', text: err?.message || 'Gagal memuat data Provider & Model AI.' };
			}
		} finally {
			if (!options?.silent) loading = false;
		}
	}

	async function handleSaveProvider(payload: UpsertAiProviderPayload) {
		savingProvider = true;
		providerModalError = null;
		try {
			const msg = await saveAiProvider(payload);
			providerModalOpen = false;
			notice = { type: 'success', text: msg };
			await loadAll();
		} catch (err: any) {
			providerModalError = err?.message || 'Gagal menyimpan provider.';
		} finally {
			savingProvider = false;
		}
	}

	async function handleToggleProvider(prov: AdminAiProviderItem) {
		try {
			const msg = await toggleAiProvider(prov.id, !prov.isActive);
			notice = { type: 'success', text: msg };
			await loadAll();
		} catch (err: any) {
			notice = { type: 'error', text: err?.message || 'Gagal mengubah status provider.' };
		}
	}

	async function handleTestProvider(prov: AdminAiProviderItem) {
		testingProviderId = prov.id;
		try {
			const res = await testAiProviderConnection(prov.id);
			notice =
				res.status === 'healthy'
					? {
							type: 'success',
							text: `Koneksi '${prov.displayName}' sehat (${res.latencyMs} ms, ${res.modelsCount} model terdeteksi).`
						}
					: {
							type: 'error',
							text: `Koneksi '${prov.displayName}' gagal: ${res.error || 'tidak diketahui'}`
						};
			await loadAll();
		} catch (err: any) {
			notice = { type: 'error', text: err?.message || 'Uji koneksi gagal.' };
		} finally {
			testingProviderId = null;
		}
	}

	async function handleDeleteProvider(prov: AdminAiProviderItem) {
		try {
			const msg = await deleteAiProvider(prov.id);
			notice = { type: 'success', text: msg };
			await loadAll();
		} catch (err: any) {
			notice = { type: 'error', text: err?.message || 'Gagal menghapus provider.' };
		}
	}

	async function handleSavePreset(payload: UpsertAdminPresetPayload) {
		savingPreset = true;
		presetModalError = null;
		try {
			const msg = await saveAdminPreset(payload);
			presetModalOpen = false;
			notice = { type: 'success', text: msg };
			await loadAll();
		} catch (err: any) {
			presetModalError = err?.message || 'Gagal menyimpan preset model.';
		} finally {
			savingPreset = false;
		}
	}

	async function handleTogglePreset(preset: AdminAiPresetItem) {
		try {
			const msg = await toggleAdminPreset(preset.id, !preset.isActive);
			notice = { type: 'success', text: msg };
			await loadAll();
		} catch (err: any) {
			notice = { type: 'error', text: err?.message || 'Gagal mengubah status preset.' };
		}
	}

	async function handleDeletePreset(preset: AdminAiPresetItem) {
		try {
			const msg = await deleteAdminPreset(preset.id);
			notice = { type: 'success', text: msg };
			await loadAll();
		} catch (err: any) {
			notice = { type: 'error', text: err?.message || 'Gagal menghapus preset.' };
		}
	}

	async function handleTestPreset(preset: AdminAiPresetItem) {
		testingPresetId = preset.id;
		sandboxResult = null;
		try {
			const res = await testAdminPresetSandbox(preset.id);
			sandboxResult = res;
			notice = res.ok
				? {
						type: 'success',
						text: `Sandbox preset '${preset.displayName}' merespons OK dalam ${res.latencyMs} ms.`
					}
				: {
						type: 'error',
						text:
							res.rateLimitHint?.friendlyAdvice ||
							`Sandbox '${preset.displayName}' ditolak provider: ${res.error || 'error'}`
					};
		} catch (err: any) {
			notice = { type: 'error', text: err?.message || 'Uji sandbox model gagal.' };
		} finally {
			testingPresetId = null;
		}
	}

	async function handleApplySuggestedMaxTokens(presetId: string, suggestedMaxTokens: number) {
		const target = presets.find((p) => p.id === presetId);
		if (!target) return;
		applyingSandboxFix = true;
		try {
			await saveAdminPreset({
				id: target.id,
				presetCode: target.presetCode,
				displayName: target.displayName,
				badge: target.badge,
				description: target.description,
				tierRequired: target.tierRequired,
				providerId: target.providerId,
				modelId: target.modelId,
				fallbackModelId: target.fallbackModelId,
				allowedPersonas: target.allowedPersonas,
				temperature: target.temperature,
				maxTokens: suggestedMaxTokens,
				maxInputTokens: target.maxInputTokens,
				timeoutMs: target.timeoutMs,
				confidenceThreshold: target.confidenceThreshold,
				systemPromptStyle: target.systemPromptStyle,
				stripThinkingTags: target.supportsReasoning ? true : target.stripThinkingTags,
				supportsVision: target.supportsVision,
				supportsAudio: target.supportsAudio,
				supportsWebSearch: target.supportsWebSearch,
				supportsReasoning: target.supportsReasoning,
				score: target.score,
				priorityOrder: target.priorityOrder,
				isActive: target.isActive,
				extraParams: target.extraParams,
				priceInputPer1m: target.priceInputPer1m,
				priceOutputPer1m: target.priceOutputPer1m
			});
			await loadAll();
			const refreshed = presets.find((p) => p.id === presetId) || target;
			await handleTestPreset(refreshed);
		} catch (err: any) {
			notice = { type: 'error', text: err?.message || 'Gagal menyesuaikan Max Output Token.' };
		} finally {
			applyingSandboxFix = false;
		}
	}

	onMount(() => {
		loadAll();
		return subscribeDomains(['admin-ai'], () => loadAll({ silent: true }));
	});

	$effect(() => {
		const sig = refreshSignal;
		if (sig > 0 && sig !== lastHandledSignal) {
			lastHandledSignal = sig;
			untrack(() => {
				loadAll();
			});
		}
	});
</script>

<div class="w-full max-w-6xl mx-auto space-y-6 pb-10">
	<header class="w-full space-y-4">
		<div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
			<div class="space-y-1.5">
				<div class="flex flex-wrap items-center gap-2">
					<h1 class="text-2xl sm:text-3xl font-intel font-normal text-[#111111] tracking-wide">
						Provider & Model AI
					</h1>
					<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E8F9E6] text-[#0E6B2B] text-[11px] font-inter font-medium border border-[#1ED10E]/30">
						<span class="w-1.5 h-1.5 rounded-full bg-[#1ED10E]"></span>
						<span>Multi-Provider · Multimodal VLM/LMM</span>
					</span>
				</div>
				<p class="text-sm font-inter text-[#4B5563]">
					Tambah provider API (OpenRouter, Gemini Direct, Groq, Qwen DashScope, Hugging Face, Custom) dan atur preset model multimodal yang tampil di Personalisasi Owner.
				</p>
			</div>

			<button
				type="button"
				disabled={loading}
				onclick={() => loadAll()}
				title="Muat ulang data"
				aria-label="Muat ulang data"
				class="self-start lg:self-auto p-2 text-[#4B5563] bg-white border border-[#E5E7EB] rounded-xl hover:bg-[#F9FAFB] hover:text-[#111111] cursor-pointer disabled:opacity-50 shrink-0"
			>
				<svg class="w-4 h-4 {loading ? 'animate-spin text-[#0E6B2B]' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M21 12a9 9 0 1 1-2.64-6.36" />
					<polyline points="21 3 21 9 15 9" />
				</svg>
			</button>
		</div>

		<div class="w-full flex items-center py-0.5">
			<div class="relative w-full flex items-center">
				<div class="w-2.5 h-2.5 rounded-full border-2 border-[#1ED10E] bg-white shrink-0"></div>
				<div class="flex-1 h-[1.5px] bg-[#1ED10E]/60"></div>
				<div class="w-2.5 h-2.5 rounded-full border-2 border-[#1ED10E] bg-white shrink-0"></div>
			</div>
		</div>
	</header>

	{#if notice}
		<div
			class="rounded-xl px-4 py-3 text-xs sm:text-sm font-inter border flex items-center justify-between gap-3 {notice.type === 'success'
				? 'bg-[#E8F9E6] border-[#1ED10E]/40 text-[#0E6B2B]'
				: 'bg-red-50 border-red-200 text-red-700'}"
		>
			<span>{notice.text}</span>
			<button type="button" onclick={() => (notice = null)} title="Tutup" aria-label="Tutup notifikasi" class="p-1 rounded-lg hover:bg-black/5 cursor-pointer shrink-0">
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
			</button>
		</div>
	{/if}

	<AiProvidersSection
		{providers}
		{defaultEnvGateway}
		{loading}
		{testingProviderId}
		onAddProvider={() => {
			editingProvider = null;
			providerModalError = null;
			providerModalOpen = true;
		}}
		onEditProvider={(p) => {
			editingProvider = p;
			providerModalError = null;
			providerModalOpen = true;
		}}
		onToggleProvider={handleToggleProvider}
		onTestProvider={handleTestProvider}
		onDeleteProvider={handleDeleteProvider}
	/>

	<CopilotPlatformConfigCard {providers} onNotice={(n) => (notice = n)} />

	<AiPresetsCatalogCard
		{presets}
		{loading}
		{testingPresetId}
		applyingFix={applyingSandboxFix}
		{sandboxResult}
		onAddPreset={() => {
			editingPreset = null;
			presetModalError = null;
			presetModalOpen = true;
		}}
		onEditPreset={(p) => {
			editingPreset = p;
			presetModalError = null;
			presetModalOpen = true;
		}}
		onTogglePreset={handleTogglePreset}
		onTestPreset={handleTestPreset}
		onDeletePreset={handleDeletePreset}
		onClearSandbox={() => (sandboxResult = null)}
		onApplySuggestedMaxTokens={handleApplySuggestedMaxTokens}
	/>

	<AddEditProviderModal
		open={providerModalOpen}
		{editingProvider}
		saving={savingProvider}
		errorMessage={providerModalError}
		onClose={() => (providerModalOpen = false)}
		onSave={handleSaveProvider}
	/>

	<AddEditModelPresetModal
		open={presetModalOpen}
		{editingPreset}
		{providers}
		saving={savingPreset}
		errorMessage={presetModalError}
		onClose={() => (presetModalOpen = false)}
		onSave={handleSavePreset}
	/>
</div>
