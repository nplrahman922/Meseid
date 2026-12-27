<script lang="ts">
	import PresetSandboxResultBox from './PresetSandboxResultBox.svelte';
	import type {
		AdminAiPresetItem,
		PresetSandboxTestResult
	} from '../provider-model-ai.types';

	interface Props {
		presets: AdminAiPresetItem[];
		loading?: boolean;
		testingPresetId?: string | null;
		applyingFix?: boolean;
		sandboxResult: PresetSandboxTestResult | null;
		onAddPreset: () => void;
		onEditPreset: (preset: AdminAiPresetItem) => void;
		onTogglePreset: (preset: AdminAiPresetItem) => void;
		onTestPreset: (preset: AdminAiPresetItem) => void;
		onDeletePreset: (preset: AdminAiPresetItem) => void;
		onClearSandbox: () => void;
		onApplySuggestedMaxTokens?: (presetId: string, suggestedMaxTokens: number) => void;
	}

	let {
		presets,
		loading = false,
		testingPresetId = null,
		applyingFix = false,
		sandboxResult,
		onAddPreset,
		onEditPreset,
		onTogglePreset,
		onTestPreset,
		onDeletePreset,
		onClearSandbox,
		onApplySuggestedMaxTokens
	}: Props = $props();

	let filterMode = $state<'all' | 'free' | 'pro' | 'multimodal'>('all');

	let defaultFreePresetId = $derived(
		presets.find((p) => p.tierRequired === 'free' && p.isActive && p.providerIsActive)?.id || null
	);

	let filteredPresets = $derived(
		presets.filter((p) => {
			if (filterMode === 'free') return p.tierRequired === 'free';
			if (filterMode === 'pro') return p.tierRequired === 'pro';
			if (filterMode === 'multimodal') return p.supportsVision || p.supportsAudio;
			return true;
		})
	);

	function personaLabel(p: 'both' | 'assistant' | 'admin'): string {
		if (p === 'assistant') return 'Asisten Owner';
		if (p === 'admin') return 'Admin Toko';
		return 'Asisten & Admin';
	}
</script>

<section class="rounded-2xl bg-white border border-[#E4E6E2] shadow-2xs overflow-hidden space-y-4">
	<div class="px-5 pt-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
		<div>
			<h2 class="text-sm font-inter font-semibold text-[#1F2421]">
				2. Katalog Preset Model AI & Integrasi Multimodal (Tampil di Owner)
			</h2>
			<p class="text-xs font-inter text-[#6B726D] mt-0.5">
				Preset aktif dengan provider aktif otomatis muncul di menu Personalisasi AI Owner sesuai tier (Gratis/Pro) dan kemampuan multimodal (LLM/VLM/LMM).
			</p>
		</div>

		<div class="flex flex-wrap items-center gap-2 shrink-0">
			<div class="inline-flex items-center p-1 rounded-xl bg-[#F7F8F6] border border-[#E4E6E2] text-xs font-inter">
				{#each [
					{ key: 'all', label: 'Semua' },
					{ key: 'multimodal', label: 'Multimodal' },
					{ key: 'free', label: 'Gratis' },
					{ key: 'pro', label: 'Pro' }
				] as opt}
					<button
						type="button"
						onclick={() => (filterMode = opt.key as any)}
						class="px-2.5 py-1 rounded-lg cursor-pointer transition-colors {filterMode === opt.key
							? 'bg-[#1B4332] text-white font-medium'
							: 'text-[#4B5563] hover:bg-[#F4F5F3]'}"
					>
						{opt.label}
					</button>
				{/each}
			</div>

			<button
				type="button"
				onclick={onAddPreset}
				class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-xs font-inter font-medium transition-colors cursor-pointer"
			>
				<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<line x1="12" y1="5" x2="12" y2="19" />
					<line x1="5" y1="12" x2="19" y2="12" />
				</svg>
				<span>Tambah Model Preset</span>
			</button>
		</div>
	</div>

	{#if sandboxResult}
		<PresetSandboxResultBox
			result={sandboxResult}
			{applyingFix}
			onClose={onClearSandbox}
			{onApplySuggestedMaxTokens}
		/>
	{/if}

	<div class="overflow-x-auto border-t border-[#E4E6E2]">
		<table class="w-full text-left border-collapse min-w-[940px]">
			<thead>
				<tr class="border-b border-[#E4E6E2] bg-[#F7F8F6] text-[11px] uppercase tracking-wider font-inter text-[#6B726D]">
					<th class="py-3 px-4 font-medium">Preset & Model ID</th>
					<th class="py-3 px-3 font-medium">Provider & Akses</th>
					<th class="py-3 px-3 font-medium">Kapabilitas Multimodal</th>
					<th class="py-3 px-3 font-medium">Token & Runtime</th>
					<th class="py-3 px-3 font-medium text-right">Tarif / 1M</th>
					<th class="py-3 px-3 font-medium text-center">Status</th>
					<th class="py-3 px-4 font-medium text-right">Aksi</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-[#F4F5F3] text-xs font-inter">
				{#if loading && presets.length === 0}
					<tr class="animate-pulse">
						<td colspan="7" class="py-6 px-4"><div class="h-4 w-full bg-[#F4F5F3] rounded"></div></td>
					</tr>
				{:else if filteredPresets.length === 0}
					<tr>
						<td colspan="7" class="py-10 px-4 text-center text-sm text-[#6B726D]">
							Tidak ada preset model AI pada filter ini.
						</td>
					</tr>
				{:else}
					{#each filteredPresets as item (item.id)}
						<tr class="hover:bg-[#F7F8F6] transition-colors">
							<td class="py-3.5 px-4 align-top">
								<div class="flex flex-wrap items-center gap-1.5">
									<span class="font-medium text-sm text-[#1F2421]">{item.displayName}</span>
									<span class="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#F4F5F3] text-[#374151]">
										{item.modalityType}
									</span>
									{#if item.id === defaultFreePresetId}
										<span class="px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-50 text-[#1B4332] border border-[#D5E2D9]" title="Model cadangan otomatis untuk akun Gratis (berdasarkan prioritas terkecil)">
											Default Gratis
										</span>
									{/if}
									{#if item.activeOwnerCount > 0}
										<span class="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#E9EFEA] text-[#1B4332]">
											Dipakai {item.activeOwnerCount} owner
										</span>
									{/if}
								</div>
								<div class="text-[11px] text-[#4B5563] mt-0.5 font-mono break-all">
									{item.modelId}
								</div>
								<div class="text-[10px] text-[#8A918C] mt-0.5">
									kode: {item.presetCode} · prioritas #{item.priorityOrder}
								</div>
							</td>

							<td class="py-3.5 px-3 align-top space-y-1">
								<div class="font-medium text-[#1F2421]">{item.providerDisplayName}</div>
								<div class="flex flex-wrap items-center gap-1.5">
									<span
										class="px-2 py-0.5 rounded-full text-[10px] font-medium border {item.tierRequired === 'free'
											? 'bg-[#F4F5F3] text-[#374151] border-[#E4E6E2]'
											: 'bg-[#E9EFEA] text-[#1B4332] border-[#1B4332]/30'}"
									>
										{item.tierRequired === 'free' ? 'Gratis' : 'Pro'}
									</span>
									<span class="text-[10px] text-[#6B726D]">
										{personaLabel(item.allowedPersonas)}
									</span>
								</div>
								{#if !item.providerIsActive}
									<div class="text-[10px] text-amber-700 font-medium">
										Provider sedang nonaktif
									</div>
								{/if}
							</td>

							<td class="py-3.5 px-3 align-top">
								<div class="flex flex-wrap gap-1">
									<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] border {item.supportsVision ? 'bg-[#E9EFEA] text-[#1B4332] border-[#1B4332]/30 font-medium' : 'bg-[#F7F8F6] text-[#8A918C] border-[#E4E6E2]'}">
										<span>Vision</span>
										{#if item.supportsVision}<svg class="w-2.5 h-2.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>{:else}<span>—</span>{/if}
									</span>
									<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] border {item.supportsAudio ? 'bg-[#E9EFEA] text-[#1B4332] border-[#1B4332]/30 font-medium' : 'bg-[#F7F8F6] text-[#8A918C] border-[#E4E6E2]'}">
										<span>Audio</span>
										{#if item.supportsAudio}<svg class="w-2.5 h-2.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>{:else}<span>—</span>{/if}
									</span>
									<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] border {item.supportsWebSearch ? 'bg-emerald-50 text-emerald-700 border-emerald-200 font-medium' : 'bg-[#F7F8F6] text-[#8A918C] border-[#E4E6E2]'}">
										<span>Web</span>
										{#if item.supportsWebSearch}<svg class="w-2.5 h-2.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>{:else}<span>—</span>{/if}
									</span>
									<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] border {item.supportsReasoning ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-[#F7F8F6] text-[#8A918C] border-[#E4E6E2]'}">
										<span>Reason</span>
										{#if item.supportsReasoning}<svg class="w-2.5 h-2.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>{:else}<span>—</span>{/if}
									</span>
								</div>
							</td>

							<td class="py-3.5 px-3 align-top text-[11px] text-[#374151] space-y-0.5">
								<div class="flex items-center gap-1">
									<span>Out: <strong>{item.maxTokens.toLocaleString('id-ID')}</strong> tok</span>
									{#if item.providerDriverType === 'groq' && item.tierRequired === 'free' && item.maxTokens > 2000}
										<span
											title="Groq Free Tier sering membatasi OTPM (mis. 1.000 tok/menit). Klik Uji untuk cek batas akun!"
											class="px-1 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-semibold"
										>
											Cek Limit
										</span>
									{/if}
								</div>
								<div class="text-[#6B726D]">In: {item.maxInputTokens.toLocaleString('id-ID')} · T={item.temperature}</div>
								<div class="text-[10px] text-[#8A918C]">
									Timeout {Math.round(item.timeoutMs / 1000)}s{item.stripThinkingTags ? ' · Strip <think>' : ''}
								</div>
							</td>

							<td class="py-3.5 px-3 align-top text-right text-[11px]">
								{#if item.tierRequired === 'free'}
									<span class="font-medium text-[#1B4332]">$0 (Gratis)</span>
								{:else}
									<div class="text-[#1F2421]">In: ${item.priceInputPer1m}</div>
									<div class="text-[#6B726D]">Out: ${item.priceOutputPer1m}</div>
								{/if}
							</td>

							<td class="py-3.5 px-3 align-top text-center">
								<span
									class="inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium border {item.isActive
										? 'bg-[#E9EFEA] text-[#1B4332] border-[#1B4332]/30'
										: 'bg-[#F4F5F3] text-[#6B726D] border-[#E4E6E2]'}"
								>
									{item.isActive ? 'Aktif' : 'Nonaktif'}
								</span>
							</td>

							<td class="py-3.5 px-4 align-top text-right">
								<div class="inline-flex items-center justify-end gap-1 whitespace-nowrap">
									<button
										type="button"
										disabled={testingPresetId === item.id}
										onclick={() => onTestPreset(item)}
										title={testingPresetId === item.id ? 'Sedang menguji sandbox...' : 'Uji Sandbox Model'}
										aria-label={testingPresetId === item.id ? 'Sedang menguji sandbox' : `Uji sandbox ${item.displayName}`}
										class="p-1.5 rounded-lg bg-[#E9EFEA] text-[#1B4332] hover:bg-[#DCE7DF] transition-colors cursor-pointer disabled:opacity-50"
									>
										{#if testingPresetId === item.id}
											<svg class="w-3.5 h-3.5 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56" /></svg>
										{:else}
											<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="5 3 19 12 5 21 5 3" /></svg>
										{/if}
									</button>
									<button
										type="button"
										onclick={() => onEditPreset(item)}
										title="Edit Preset"
										aria-label={`Edit preset ${item.displayName}`}
										class="p-1.5 rounded-lg bg-white border border-[#E4E6E2] text-[#374151] hover:bg-[#F7F8F6] hover:text-[#1F2421] transition-colors cursor-pointer"
									>
										<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" /></svg>
									</button>
									{#if item.presetCode !== 'nemotron-free'}
										<button
											type="button"
											onclick={() => onTogglePreset(item)}
											title={item.isActive ? 'Nonaktifkan Preset' : 'Aktifkan Preset'}
											aria-label={item.isActive ? `Nonaktifkan ${item.displayName}` : `Aktifkan ${item.displayName}`}
											class="p-1.5 rounded-lg border transition-colors cursor-pointer {item.isActive
												? 'bg-white border-[#E4E6E2] text-[#374151] hover:bg-amber-50 hover:text-amber-700 hover:border-amber-200'
												: 'bg-[#E9EFEA]/60 border-[#D5E2D9] text-[#1B4332] hover:bg-[#E9EFEA]'}"
										>
											<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18.36 6.64a9 9 0 1 1-12.73 0" /><line x1="12" y1="2" x2="12" y2="12" /></svg>
										</button>
										{#if item.activeOwnerCount === 0}
											<button
												type="button"
												onclick={() => onDeletePreset(item)}
												title="Hapus Preset"
												aria-label={`Hapus preset ${item.displayName}`}
												class="p-1.5 rounded-lg text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200 transition-colors cursor-pointer"
											>
												<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6" /><path d="M14 11v6" /><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></svg>
											</button>
										{/if}
									{/if}
								</div>
							</td>
						</tr>
					{/each}
				{/if}
			</tbody>
		</table>
	</div>
</section>
