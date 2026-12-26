<script lang="ts">
	import type { AdminAiProviderItem, DiscoveredProviderModel } from '../provider-model-ai.types';
	import { discoverProviderModels } from '../provider-model-ai-api.service';

	interface Props {
		idPrefix: string;
		providerLabel: string;
		modelLabel: string;
		emptyOptionLabel: string;
		placeholder: string;
		providers: AdminAiProviderItem[];
		providerId: string;
		modelId: string;
		onProviderChange: (id: string) => void;
		onModelChange: (id: string) => void;
		onNotice?: (notice: { type: 'success' | 'error'; text: string }) => void;
	}

	let {
		idPrefix,
		providerLabel,
		modelLabel,
		emptyOptionLabel,
		placeholder,
		providers,
		providerId,
		modelId,
		onProviderChange,
		onModelChange,
		onNotice
	}: Props = $props();

	const NON_TOOL_MODEL_RE =
		/(-tts|-image|-live|-transcribe|nano-banana|robotics|computer-use|embedding|whisper|audio-only)/i;

	let discovering = $state(false);
	let models = $state<DiscoveredProviderModel[]>([]);

	async function handleDiscover(targetId?: string) {
		const pid = targetId ?? providerId;
		if (!pid || discovering) return;
		discovering = true;
		try {
			const allModels = await discoverProviderModels(pid);
			models = allModels.filter((m) => !NON_TOOL_MODEL_RE.test(m.id));
			if (models.length === 0) {
				onNotice?.({
					type: 'error',
					text: `Provider tidak mengembalikan model chat yang mendukung Tool Calling.`
				});
			} else {
				onNotice?.({
					type: 'success',
					text: `Ditemukan ${models.length} model chat (model -tts/-image/-live disaring). Klik kotak ${modelLabel} untuk memilih.`
				});
			}
		} catch (err: any) {
			onNotice?.({ type: 'error', text: err?.message || 'Gagal menarik daftar model.' });
		} finally {
			discovering = false;
		}
	}
</script>

<div class="space-y-2.5">
	<div class="space-y-1.5">
		<label for="{idPrefix}-provider" class="block text-xs font-inter font-semibold text-[#374151]">
			{providerLabel}
		</label>
		<div class="flex gap-2">
			<select
				id="{idPrefix}-provider"
				value={providerId}
				onchange={(e) => {
					const nextId = (e.currentTarget as HTMLSelectElement).value;
					onProviderChange(nextId);
					models = [];
					if (nextId) handleDiscover(nextId);
				}}
				class="flex-1 rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-xs sm:text-sm font-inter text-[#111111] focus:border-[#0E6B2B] focus:outline-hidden"
			>
				<option value="">{emptyOptionLabel}</option>
				{#each providers as p}
					<option value={p.id}>{p.displayName} ({p.driverType})</option>
				{/each}
			</select>
			<button
				type="button"
				disabled={!providerId || discovering}
				onclick={() => handleDiscover()}
				class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#D1D5DB] bg-[#FAFAFA] hover:bg-[#F3F4F6] text-xs font-inter font-medium text-[#374151] cursor-pointer disabled:opacity-50 shrink-0"
			>
				<svg
					class="w-3.5 h-3.5 {discovering ? 'animate-spin' : ''}"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<circle cx="11" cy="11" r="8" />
					<line x1="21" y1="21" x2="16.65" y2="16.65" />
				</svg>
				<span>Cari Model</span>
			</button>
		</div>
	</div>

	<div class="space-y-1.5">
		<label for="{idPrefix}-model" class="block text-xs font-inter font-semibold text-[#374151]">
			{modelLabel}
		</label>
		<input
			id="{idPrefix}-model"
			type="text"
			list="{idPrefix}-discovered-models"
			value={modelId}
			oninput={(e) => onModelChange((e.currentTarget as HTMLInputElement).value)}
			{placeholder}
			class="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-xs sm:text-sm font-inter text-[#111111] focus:border-[#0E6B2B] focus:outline-hidden"
		/>
		<datalist id="{idPrefix}-discovered-models">
			{#each models as m}
				<option value={m.id}>{m.name || m.id}</option>
			{/each}
		</datalist>
	</div>
</div>
