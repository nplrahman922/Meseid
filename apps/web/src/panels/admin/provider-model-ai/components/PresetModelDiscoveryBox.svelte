<script lang="ts">
	import { discoverProviderModels } from '../provider-model-ai-api.service';
	import {
		PROVIDER_TOKEN_GUIDES,
		type AdminAiProviderItem,
		type AiProviderDriverType,
		type DiscoveredProviderModel
	} from '../provider-model-ai.types';

	interface Props {
		providers: AdminAiProviderItem[];
		providerId: string;
		modelId: string;
		tierRequired: 'free' | 'pro';
		onChangeProviderId: (id: string) => void;
		onChangeModelId: (id: string) => void;
		onSelectDiscovered: (model: DiscoveredProviderModel, safeMaxTokens: number) => void;
		onApplyRecommendedMaxTokens: (recommended: number) => void;
	}

	let {
		providers,
		providerId,
		modelId,
		tierRequired,
		onChangeProviderId,
		onChangeModelId,
		onSelectDiscovered,
		onApplyRecommendedMaxTokens
	}: Props = $props();

	let discoveredModels = $state<DiscoveredProviderModel[]>([]);
	let discovering = $state(false);
	let discoverError = $state<string | null>(null);
	let discoverSearch = $state('');
	let pricingFilter = $state<'all' | 'free' | 'paid'>('all');
	let visionOnly = $state(false);
	let visibleLimit = $state(60);

	let activeDriver = $derived<AiProviderDriverType>(
		providers.find((p) => p.id === providerId)?.driverType || 'vercel_gateway'
	);
	let tokenGuide = $derived(PROVIDER_TOKEN_GUIDES[activeDriver]);
	let recommendedMaxTokens = $derived(
		tierRequired === 'free' ? tokenGuide.safeFreeMaxTokens : tokenGuide.safeProMaxTokens
	);

	let freeCount = $derived(discoveredModels.filter((m) => m.isFreeHint).length);
	let paidCount = $derived(discoveredModels.filter((m) => !m.isFreeHint).length);
	let hasPricingMetadata = $derived(
		discoveredModels.some(
			(m) =>
				m.isFreeHint ||
				m.priceInputPer1mHint !== undefined ||
				m.priceOutputPer1mHint !== undefined
		)
	);
	let visionCount = $derived(discoveredModels.filter((m) => m.supportsVisionHint).length);

	let matchedDiscovered = $derived(
		discoveredModels.filter((m) => {
			if (hasPricingMetadata) {
				if (pricingFilter === 'free' && !m.isFreeHint) return false;
				if (pricingFilter === 'paid' && m.isFreeHint) return false;
			}
			if (visionOnly && !m.supportsVisionHint) return false;
			const q = discoverSearch.trim().toLowerCase();
			if (!q) return true;
			return m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q);
		})
	);

	let visibleDiscovered = $derived(matchedDiscovered.slice(0, visibleLimit));

	$effect(() => {
		providerId;
		discoveredModels = [];
		discoverError = null;
		discoverSearch = '';
		pricingFilter = 'all';
		visionOnly = false;
		visibleLimit = 60;
	});

	$effect(() => {
		// Reset pagination window whenever search/filter criteria change
		discoverSearch;
		pricingFilter;
		visionOnly;
		visibleLimit = 60;
	});

	function fmtK(n?: number): string {
		if (!n) return '';
		return n >= 1000 ? `${Math.round(n / 1000)}k` : String(n);
	}

	async function handleDiscover() {
		if (!providerId) {
			discoverError = 'Pilih provider eksternal terlebih dahulu untuk menarik daftar /models.';
			return;
		}
		discovering = true;
		discoverError = null;
		try {
			discoveredModels = await discoverProviderModels(providerId);
			if (discoveredModels.length === 0) {
				discoverError = 'Provider tidak mengembalikan daftar model. Ketik Model ID secara manual.';
			}
		} catch (err: any) {
			discoverError = err?.message || 'Gagal menarik daftar model.';
		} finally {
			discovering = false;
		}
	}
</script>

<div class="rounded-xl bg-[#F7F8F6] border border-[#E4E6E2] p-3.5 space-y-3">
	<div class="flex flex-col sm:flex-row sm:items-end gap-2.5">
		<div class="flex-1">
			<label for="preset-provider" class="block text-[11px] text-[#4B5563] mb-1">Provider API</label>
			<select
				id="preset-provider"
				value={providerId}
				required
				onchange={(e) => onChangeProviderId(e.currentTarget.value)}
				class="w-full px-3 py-2 text-xs font-inter text-[#111827] border border-[#D1D5DB] rounded-lg bg-white focus:outline-none focus:border-[#1B4332] focus:ring-2 focus:ring-[#1B4332]/15"
			>
				{#if providers.length === 0}
					<option value="" disabled>Belum ada provider aktif — tambahkan Provider AI terlebih dahulu</option>
				{:else}
					<option value="" disabled>Pilih Provider API...</option>
					{#each providers as p (p.id)}
						<option value={p.id}>{p.displayName} ({p.providerCode})</option>
					{/each}
				{/if}
			</select>
		</div>
		<button
			type="button"
			disabled={discovering || !providerId}
			onclick={handleDiscover}
			class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#E9EFEA] text-[#1B4332] border border-[#D5E2D9] font-medium hover:bg-[#DCE7DF] cursor-pointer disabled:opacity-45 shrink-0"
		>
			<svg class="w-3.5 h-3.5 shrink-0 {discovering ? 'animate-spin' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
			<span>{discovering ? 'Menarik...' : 'Tarik Daftar Model'}</span>
		</button>
	</div>

	<!-- Panduan Batas Token Akun per Provider -->
	<div class="rounded-lg bg-amber-50/80 border border-amber-200 px-3 py-2 text-[11px] text-amber-900 space-y-1">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<span class="font-semibold">Panduan Batas Token ({tierRequired === 'free' ? 'Tier Gratis' : 'Tier Pro'}):</span>
			<button
				type="button"
				onclick={() => onApplyRecommendedMaxTokens(recommendedMaxTokens)}
				class="px-2 py-0.5 rounded-md bg-white border border-amber-300 text-amber-900 font-medium hover:bg-amber-100 cursor-pointer"
			>
				Pakai Saran Aman ({recommendedMaxTokens.toLocaleString('id-ID')} tok)
			</button>
		</div>
		<p class="leading-snug text-amber-800">{tokenGuide.freeTierLimitSummary}</p>
		<p class="text-[10px] text-amber-700 leading-snug">
			Catatan: <code>/models</code> hanya menampilkan kapasitas maksimal model (bukan limit rate-limit akun). Setelah simpan, klik tombol <strong>Uji</strong> untuk melihat header kuota akun live.
		</p>
	</div>

	{#if discoverError}
		<p class="text-[11px] text-amber-700">{discoverError}</p>
	{/if}

	{#if discoveredModels.length > 0}
		<div class="space-y-2">
			<!-- Filter Gratis vs Berbayar + Vision -->
			<div class="flex flex-wrap items-center justify-between gap-2">
				{#if hasPricingMetadata}
					<div class="inline-flex items-center p-0.5 rounded-lg bg-white border border-[#E4E6E2] text-[10px]">
						<button
							type="button"
							onclick={() => (pricingFilter = 'all')}
							class="px-2 py-1 rounded-md cursor-pointer transition-colors {pricingFilter === 'all'
								? 'bg-[#1B4332] text-white font-medium'
								: 'text-[#4B5563] hover:bg-[#F4F5F3]'}"
						>
							Semua ({discoveredModels.length})
						</button>
						<button
							type="button"
							onclick={() => (pricingFilter = 'free')}
							class="px-2 py-1 rounded-md cursor-pointer transition-colors {pricingFilter === 'free'
								? 'bg-[#1B4332] text-white font-medium'
								: 'text-[#1B4332] hover:bg-[#E9EFEA]'}"
						>
							Gratis ({freeCount})
						</button>
						<button
							type="button"
							onclick={() => (pricingFilter = 'paid')}
							class="px-2 py-1 rounded-md cursor-pointer transition-colors {pricingFilter === 'paid'
								? 'bg-[#374151] text-white font-medium'
								: 'text-[#4B5563] hover:bg-[#F4F5F3]'}"
						>
							Berbayar ({paidCount})
						</button>
					</div>
				{:else}
					<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-[10px] font-medium text-sky-800">
						Ikuti Tier Akun ({discoveredModels.length} model · API tidak kirim info tarif)
					</span>
				{/if}

				<button
					type="button"
					onclick={() => (visionOnly = !visionOnly)}
					class="px-2 py-1 rounded-lg border text-[10px] cursor-pointer transition-colors {visionOnly
						? 'bg-[#E9EFEA] text-[#1B4332] border-[#1B4332]/50 font-semibold'
						: 'bg-white text-[#4B5563] border-[#E4E6E2] hover:bg-[#F7F8F6]'}"
				>
					Vision / VLM ({visionCount})
				</button>
			</div>

			{#if !hasPricingMetadata}
				<p class="text-[10px] text-[#6B726D] leading-snug">
					Catatan: Endpoint <code>/models</code> provider ini tidak menyertakan tarif gratis/berbayar per model. Status gratis atau berbayar mengikuti <strong>Free Tier / Billing</strong> akun provider Anda (bukan otomatis berbayar).
				</p>
			{/if}

			<input
				type="search"
				bind:value={discoverSearch}
				placeholder="Cari nama/ID di {matchedDiscovered.length} model cocok (mis. qwen, gemini, llama, deepseek)..."
				class="w-full px-2.5 py-1.5 text-xs font-inter text-[#111827] placeholder:text-[#8A918C] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#1B4332]"
			/>

			<div class="max-h-44 overflow-y-auto flex flex-wrap gap-1.5 p-2 bg-white rounded-lg border border-[#E4E6E2]">
				{#if visibleDiscovered.length === 0}
					<p class="text-[11px] text-[#6B726D] py-2 px-1">
						Tidak ada model cocok pada filter ini.
					</p>
				{:else}
					{#each visibleDiscovered as dm (dm.id)}
						<button
							type="button"
							onclick={() => {
								const cap = dm.maxOutputTokens ? Math.min(recommendedMaxTokens, dm.maxOutputTokens) : recommendedMaxTokens;
								onSelectDiscovered(dm, cap);
							}}
							class="px-2 py-1 rounded text-[10px] border cursor-pointer text-left {modelId === dm.id
								? 'bg-[#1B4332] text-white border-[#1B4332]'
								: dm.isFreeHint
									? 'bg-[#F7FDF6] text-[#1B4332] border-[#D5E2D9] hover:bg-[#E9EFEA]'
									: 'bg-[#F7F8F6] text-[#374151] border-[#E4E6E2] hover:bg-[#F4F5F3]'}"
						>
							<span class="font-mono">{dm.id}</span>
							{#if dm.contextWindow}
								<span class="opacity-75"> · ctx {fmtK(dm.contextWindow)}</span>
							{/if}
							{#if dm.maxOutputTokens}
								<span class="opacity-75"> · max {fmtK(dm.maxOutputTokens)}</span>
							{/if}
							{#if dm.supportsVisionHint}
								<span class="font-semibold"> · VLM</span>
							{/if}
							{#if dm.supportsReasoningHint}
								<span> · Reason</span>
							{/if}
							{#if dm.isFreeHint}
								<span class="font-semibold"> · Gratis</span>
							{:else if dm.priceInputPer1mHint !== undefined}
								<span class="opacity-75"> · ${dm.priceInputPer1mHint}/1M</span>
							{/if}
						</button>
					{/each}
				{/if}
			</div>

			<!-- Transparansi jumlah tampil + tombol tampilkan lebih banyak / semua -->
			<div class="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#6B726D]">
				<span>
					Menampilkan <strong class="text-[#1F2421]">{visibleDiscovered.length}</strong> dari
					<strong class="text-[#1F2421]">{matchedDiscovered.length}</strong> model cocok
				</span>
				{#if visibleDiscovered.length < matchedDiscovered.length}
					<div class="flex items-center gap-2">
						<button
							type="button"
							onclick={() => (visibleLimit += 100)}
							class="text-[#1B4332] font-medium hover:underline cursor-pointer"
						>
							+100 lagi
						</button>
						<span>·</span>
						<button
							type="button"
							onclick={() => (visibleLimit = matchedDiscovered.length)}
							class="text-[#1B4332] font-medium hover:underline cursor-pointer"
						>
							Tampilkan Semua ({matchedDiscovered.length})
						</button>
					</div>
				{/if}
			</div>
		</div>
	{/if}

	<div>
		<label for="preset-model-id" class="block text-[11px] text-[#4B5563] mb-1">
			Model ID (Persis seperti di provider) *
		</label>
		<input
			id="preset-model-id"
			type="text"
			value={modelId}
			oninput={(e) => onChangeModelId(e.currentTarget.value)}
			required
			placeholder="Contoh: gemini-2.5-flash / qwen-vl-max / llama-3.3-70b-versatile"
			class="w-full px-3 py-2 font-mono text-[11px] bg-white border border-[#E4E6E2] rounded-xl focus:outline-none focus:border-[#1B4332]"
		/>
	</div>
</div>
