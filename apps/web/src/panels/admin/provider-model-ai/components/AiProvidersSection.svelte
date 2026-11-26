<script lang="ts">
	import type { AdminAiProviderItem } from '../provider-model-ai.types';
	import { formatSyncTime } from '../../ringkasan/ringkasan-api.service';

	interface Props {
		providers: AdminAiProviderItem[];
		defaultEnvGateway: { baseUrl: string; hasApiKey: boolean; apiKeyHint: string | null } | null;
		loading?: boolean;
		testingProviderId?: string | null;
		onAddProvider: () => void;
		onEditProvider: (provider: AdminAiProviderItem) => void;
		onToggleProvider: (provider: AdminAiProviderItem) => void;
		onTestProvider: (provider: AdminAiProviderItem) => void;
		onDeleteProvider: (provider: AdminAiProviderItem) => void;
	}

	let {
		providers,
		defaultEnvGateway,
		loading = false,
		testingProviderId = null,
		onAddProvider,
		onEditProvider,
		onToggleProvider,
		onTestProvider,
		onDeleteProvider
	}: Props = $props();

	function driverLabel(driver: string): string {
		const map: Record<string, string> = {
			vercel_gateway: 'Vercel Gateway',
			openrouter: 'OpenRouter',
			huggingface_router: 'Hugging Face',
			gemini_openai: 'Gemini Direct',
			groq: 'Groq Cloud',
			qwen_dashscope: 'Qwen DashScope',
			openai_compatible: 'OpenAI-Compat'
		};
		return map[driver] || driver;
	}
</script>

<section class="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-2xs space-y-4">
	<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
		<div>
			<h2 class="text-sm font-intel font-semibold text-[#111111]">
				1. Daftar Provider API AI (Multi-Platform)
			</h2>
			<p class="text-xs font-inter text-[#6B7280] mt-0.5">
				Kelola kredensial OpenRouter, Google Gemini Direct, Groq, Qwen DashScope, Hugging Face, atau Custom Gateway. API Key dienkripsi AES-256-GCM.
			</p>
		</div>

		<button
			type="button"
			onclick={onAddProvider}
			class="inline-flex items-center gap-1.5 self-start sm:self-auto px-3.5 py-2 rounded-xl bg-[#0E6B2B] hover:bg-[#0B5522] text-white text-xs font-inter font-medium transition-colors cursor-pointer shrink-0"
		>
			<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<line x1="12" y1="5" x2="12" y2="19" />
				<line x1="5" y1="12" x2="19" y2="12" />
			</svg>
			<span>Tambah Provider AI</span>
		</button>
	</div>

	<!-- Legacy .env warning banner (hanya tampil jika masih ada key .env yang belum dipindah ke DB) -->
	{#if defaultEnvGateway && defaultEnvGateway.hasApiKey}
		<div class="rounded-xl bg-amber-50/70 border border-amber-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-inter">
			<div class="space-y-0.5">
				<div class="flex flex-wrap items-center gap-2">
					<span class="font-semibold text-amber-900">Kredensial Legacy (.env) Terdeteksi</span>
					<span class="px-2 py-0.5 rounded-full text-[10px] font-medium bg-white text-amber-800 border border-amber-200">
						Disarankan pindah ke Daftar Provider di bawah
					</span>
				</div>
				<div class="text-[11px] text-amber-800">
					Endpoint: <code class="text-[11px] text-amber-950">{defaultEnvGateway.baseUrl}</code>
					{#if defaultEnvGateway.apiKeyHint}
						· Key: <code>{defaultEnvGateway.apiKeyHint}</code>
					{/if}
				</div>
			</div>
		</div>
	{/if}

	{#if loading && providers.length === 0}
		<div class="grid grid-cols-1 md:grid-cols-2 gap-3 animate-pulse">
			<div class="h-32 rounded-xl bg-[#F3F4F6]"></div>
			<div class="h-32 rounded-xl bg-[#F3F4F6]"></div>
		</div>
	{:else if providers.length === 0}
		<div class="rounded-xl bg-[#FAFAFA] border border-dashed border-[#E5E7EB] py-8 px-4 text-center space-y-2">
			<p class="text-xs sm:text-sm font-inter text-[#4B5563]">
				Belum ada provider eksternal tambahan yang didaftarkan.
			</p>
			<p class="text-[11px] font-inter text-[#6B7280]">
				Klik <strong>+ Tambah Provider AI</strong> untuk menghubungkan OpenRouter, Gemini Direct, Groq, Qwen DashScope, atau Hugging Face.
			</p>
		</div>
	{:else}
		<div class="grid grid-cols-1 md:grid-cols-2 gap-3">
			{#each providers as prov (prov.id)}
				<article class="rounded-xl border border-[#E5E7EB] p-4 space-y-3 bg-white hover:border-[#C6F0C2] transition-colors">
					<div class="flex items-start justify-between gap-2">
						<div class="min-w-0">
							<div class="flex flex-wrap items-center gap-1.5">
								<h3 class="text-sm font-intel font-semibold text-[#111111] truncate">
									{prov.displayName}
								</h3>
								<span class="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#F3F4F6] text-[#374151]">
									{driverLabel(prov.driverType)}
								</span>
							</div>
							<div class="text-[11px] font-inter text-[#6B7280] mt-0.5 truncate" title={prov.baseUrl}>
								<code>{prov.providerCode}</code> · {prov.baseUrl}
							</div>
						</div>

						<span
							class="px-2 py-0.5 rounded-full text-[10px] font-medium border shrink-0 {prov.isActive
								? 'bg-[#E8F9E6] text-[#0E6B2B] border-[#1ED10E]/30'
								: 'bg-[#F3F4F6] text-[#6B7280] border-[#E5E7EB]'}"
						>
							{prov.isActive ? 'Aktif' : 'Nonaktif'}
						</span>
					</div>

					<div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-inter text-[#4B5563]">
						<span>
							API Key:
							<strong class="text-[#111111]">
								{prov.hasApiKey ? prov.apiKeyHint || 'Tersimpan' : 'Tanpa Key'}
							</strong>
						</span>
						<span>·</span>
						<span>Preset terkait: <strong class="text-[#111111]">{prov.presetCount}</strong></span>
						{#if prov.lastTestStatus}
							<span>·</span>
							<span class="{prov.lastTestStatus === 'healthy' ? 'text-[#0E6B2B]' : 'text-red-600'} font-medium">
								{prov.lastTestStatus === 'healthy'
									? `OK (${prov.lastTestLatencyMs ?? 0} ms)`
									: 'Gagal Uji'}
							</span>
						{/if}
					</div>

					{#if prov.lastTestError}
						<div class="rounded-lg bg-red-50 border border-red-200 px-2.5 py-1.5 text-[11px] text-red-700 font-inter truncate" title={prov.lastTestError}>
							{prov.lastTestError}
						</div>
					{:else if prov.lastTestedAt}
						<div class="text-[10px] text-[#9CA3AF] font-inter">
							Uji terakhir: {formatSyncTime(prov.lastTestedAt)}
						</div>
					{/if}

					<div class="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F3F4F6] text-xs font-inter">
						<button
							type="button"
							disabled={testingProviderId === prov.id}
							onclick={() => onTestProvider(prov)}
							class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#E8F9E6] text-[#0E6B2B] hover:bg-[#D5F5D1] font-medium cursor-pointer disabled:opacity-50"
						>
							<svg class="w-3.5 h-3.5 shrink-0 {testingProviderId === prov.id ? 'animate-spin' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></svg>
							<span>{testingProviderId === prov.id ? 'Menguji...' : 'Uji Koneksi'}</span>
						</button>
						<button
							type="button"
							onclick={() => onEditProvider(prov)}
							class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#E5E7EB] text-[#374151] hover:bg-[#F9FAFB] cursor-pointer"
						>
							<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" /></svg>
							<span>Edit</span>
						</button>
						<button
							type="button"
							onclick={() => onToggleProvider(prov)}
							class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#E5E7EB] text-[#374151] hover:bg-[#F9FAFB] cursor-pointer"
						>
							<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18.36 6.64a9 9 0 1 1-12.73 0" /><line x1="12" y1="2" x2="12" y2="12" /></svg>
							<span>{prov.isActive ? 'Nonaktifkan' : 'Aktifkan'}</span>
						</button>
						{#if prov.presetCount === 0}
							<button
								type="button"
								onclick={() => onDeleteProvider(prov)}
								title="Hapus Provider"
								aria-label={`Hapus provider ${prov.displayName}`}
								class="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
							>
								<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6" /><path d="M14 11v6" /><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></svg>
								<span>Hapus</span>
							</button>
						{/if}
					</div>
				</article>
			{/each}
		</div>
	{/if}
</section>
