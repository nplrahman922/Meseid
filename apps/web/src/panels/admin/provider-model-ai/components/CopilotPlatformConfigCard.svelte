<script lang="ts">
	import { onMount } from 'svelte';
	import type { AdminAiProviderItem } from '../provider-model-ai.types';
	import type {
		AdminCopilotPlatformConfig,
		CopilotToolSandboxTestResult
	} from '../copilot-config.types';
	import {
		fetchAdminCopilotConfig,
		saveAdminCopilotConfig,
		testAdminCopilotToolCalling
	} from '../copilot-config-api.service';
	import CopilotModelPickerField from './CopilotModelPickerField.svelte';

	interface Props {
		providers: AdminAiProviderItem[];
		onNotice?: (notice: { type: 'success' | 'error'; text: string }) => void;
	}

	let { providers = [], onNotice }: Props = $props();

	let loading = $state(true);
	let saving = $state(false);
	let testing = $state(false);
	let sandboxResult = $state<CopilotToolSandboxTestResult | null>(null);

	let isEnabled = $state(true);
	let primaryProviderId = $state<string>('');
	let primaryModelId = $state<string>('');
	let fallbackProviderId = $state<string>('');
	let fallbackModelId = $state<string>('');
	let proDailyMessageLimit = $state(200);
	let maxToolIterations = $state(4);
	let maxOutputTokens = $state(2048);
	let temperature = $state(0.25);
	let proposalTtlMinutes = $state(15);
	let lastTestStatus = $state<'passed' | 'failed' | null>(null);
	let lastTestLatencyMs = $state<number | null>(null);
	let lastTestError = $state<string | null>(null);

	let activeProviders = $derived(providers.filter((p) => p.isActive));

	function applyConfig(cfg: AdminCopilotPlatformConfig) {
		isEnabled = cfg.isEnabled;
		primaryProviderId = cfg.primaryProviderId || '';
		primaryModelId = cfg.primaryModelId || '';
		fallbackProviderId = cfg.fallbackProviderId || '';
		fallbackModelId = cfg.fallbackModelId || '';
		proDailyMessageLimit = cfg.proDailyMessageLimit;
		maxToolIterations = cfg.maxToolIterations;
		maxOutputTokens = cfg.maxOutputTokens;
		temperature = cfg.temperature;
		proposalTtlMinutes = cfg.proposalTtlMinutes;
		lastTestStatus = cfg.lastToolTestStatus;
		lastTestLatencyMs = cfg.lastToolTestLatencyMs;
		lastTestError = cfg.lastToolTestError;
	}

	async function loadConfig() {
		loading = true;
		try {
			applyConfig(await fetchAdminCopilotConfig());
		} catch (err: any) {
			onNotice?.({ type: 'error', text: err?.message || 'Gagal memuat konfigurasi Copilot AI.' });
		} finally {
			loading = false;
		}
	}

	async function handleSave() {
		saving = true;
		try {
			const res = await saveAdminCopilotConfig({
				isEnabled,
				primaryProviderId: primaryProviderId || null,
				primaryModelId: primaryModelId.trim() || null,
				fallbackProviderId: fallbackProviderId || null,
				fallbackModelId: fallbackModelId.trim() || null,
				proDailyMessageLimit: Number(proDailyMessageLimit) || 200,
				maxToolIterations: Number(maxToolIterations) || 4,
				maxOutputTokens: Number(maxOutputTokens) || 2048,
				temperature: Number(temperature) || 0.25,
				proposalTtlMinutes: Number(proposalTtlMinutes) || 15
			});
			applyConfig(res.config);
			onNotice?.({ type: 'success', text: res.message });
		} catch (err: any) {
			onNotice?.({ type: 'error', text: err?.message || 'Gagal menyimpan konfigurasi Copilot.' });
		} finally {
			saving = false;
		}
	}

	async function handleTestSandbox() {
		if (!primaryProviderId || !primaryModelId.trim()) {
			onNotice?.({ type: 'error', text: 'Pilih Provider dan isi Model Utama Copilot terlebih dahulu.' });
			return;
		}
		testing = true;
		try {
			const res = await testAdminCopilotToolCalling({
				primaryProviderId,
				primaryModelId: primaryModelId.trim()
			});
			sandboxResult = res;
			lastTestStatus = res.status;
			lastTestLatencyMs = res.latencyMs;
			lastTestError = res.error;
			onNotice?.({
				type: res.status === 'passed' ? 'success' : 'error',
				text:
					res.status === 'passed'
						? `Uji Tool Calling Copilot LULUS (${res.latencyMs} ms).`
						: `Uji Tool Calling gagal: ${res.error || 'tidak diketahui'}`
			});
		} catch (err: any) {
			onNotice?.({ type: 'error', text: err?.message || 'Gagal menjalankan uji sandbox Copilot.' });
		} finally {
			testing = false;
		}
	}

	onMount(() => {
		loadConfig();
	});
</script>

<section class="bg-white border border-[#E5E7EB] border-t-4 border-t-[#0E6B2B] rounded-2xl p-5 sm:p-6 space-y-5">
	<div class="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
		<div class="space-y-1">
			<div class="flex flex-wrap items-center gap-2">
				<h2 class="text-base sm:text-lg font-intel font-semibold text-[#111111]">
					Konfigurasi Asisten Copilot AI (Sidebar Owner)
				</h2>
				<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] text-[11px] font-inter font-semibold">
					<svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
						<path d="M7 11V7a5 5 0 0 1 10 0v4" />
					</svg>
					<span>Khusus Paket Pro</span>
				</span>
			</div>
			<p class="text-xs sm:text-sm font-inter text-[#4B5563]">
				Pilih model utama & fallback dari Provider API AI yang sudah diimpor di atas. Akun Gratis dikunci otomatis oleh sistem (HTTP 403 PRO_REQUIRED).
			</p>
		</div>

		<label class="inline-flex items-center gap-2.5 cursor-pointer select-none shrink-0">
			<input
				type="checkbox"
				bind:checked={isEnabled}
				class="w-4 h-4 rounded border-[#D1D5DB] text-[#0E6B2B] focus:ring-[#0E6B2B]"
			/>
			<span class="text-xs sm:text-sm font-inter font-medium text-[#111111]">
				Aktifkan Copilot Global
			</span>
		</label>
	</div>

	{#if loading}
		<div class="py-6 text-xs font-inter text-[#6B7280]">Memuat konfigurasi Copilot AI...</div>
	{:else}
		<div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
			<div class="space-y-4">
				<CopilotModelPickerField
					idPrefix="copilot-primary"
					providerLabel="Provider Utama Copilot"
					modelLabel="Model ID Utama (Mendukung Tool Calling)"
					emptyOptionLabel="-- Pilih Provider AI Aktif --"
					placeholder="Contoh: models/gemini-3.5-flash-lite atau google/gemini-3.8-flash"
					providers={activeProviders}
					providerId={primaryProviderId}
					modelId={primaryModelId}
					onProviderChange={(v) => (primaryProviderId = v)}
					onModelChange={(v) => (primaryModelId = v)}
					{onNotice}
				/>

				<div class="pt-3 border-t border-[#F3F4F6]">
					<CopilotModelPickerField
						idPrefix="copilot-fallback"
						providerLabel="Provider Fallback (Opsional)"
						modelLabel="Model ID Fallback"
						emptyOptionLabel="-- Tanpa Fallback --"
						placeholder="Contoh: models/gemini-3.1-flash-lite atau google/gemini-3.8-flash"
						providers={activeProviders}
						providerId={fallbackProviderId}
						modelId={fallbackModelId}
						onProviderChange={(v) => (fallbackProviderId = v)}
						onModelChange={(v) => (fallbackModelId = v)}
						{onNotice}
					/>
				</div>
			</div>

			<div class="space-y-3.5">
				<div class="grid grid-cols-2 gap-3">
					<div class="space-y-1.5">
						<label for="copilot-pro-limit" class="block text-xs font-inter font-semibold text-[#374151]">
							Batas Pesan/Hari (Pro)
						</label>
						<input
							id="copilot-pro-limit"
							type="number"
							min="1"
							max="10000"
							bind:value={proDailyMessageLimit}
							class="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-xs sm:text-sm font-inter text-[#111111]"
						/>
					</div>
					<div class="space-y-1.5">
						<label for="copilot-max-tokens" class="block text-xs font-inter font-semibold text-[#374151]">
							Maks Output Token
						</label>
						<input
							id="copilot-max-tokens"
							type="number"
							min="256"
							max="8192"
							bind:value={maxOutputTokens}
							class="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-xs sm:text-sm font-inter text-[#111111]"
						/>
					</div>
					<div class="space-y-1.5">
						<label for="copilot-max-iter" class="block text-xs font-inter font-semibold text-[#374151]">
							Maks Iterasi Tool
						</label>
						<input
							id="copilot-max-iter"
							type="number"
							min="1"
							max="8"
							bind:value={maxToolIterations}
							class="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-xs sm:text-sm font-inter text-[#111111]"
						/>
					</div>
					<div class="space-y-1.5">
						<label for="copilot-ttl" class="block text-xs font-inter font-semibold text-[#374151]">
							Masa Berlaku Proposal (Mnt)
						</label>
						<input
							id="copilot-ttl"
							type="number"
							min="1"
							max="120"
							bind:value={proposalTtlMinutes}
							class="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-xs sm:text-sm font-inter text-[#111111]"
						/>
					</div>
				</div>

				<div class="rounded-xl border p-3.5 space-y-2 {lastTestStatus === 'passed' ? 'bg-[#F0FDF4] border-[#BBF7D0]' : lastTestStatus === 'failed' ? 'bg-red-50 border-red-200' : 'bg-[#FAFAFA] border-[#E5E7EB]'}">
					<div class="flex items-center justify-between gap-2">
						<div class="flex items-center gap-1.5 text-xs font-inter font-semibold {lastTestStatus === 'passed' ? 'text-[#0E6B2B]' : lastTestStatus === 'failed' ? 'text-red-700' : 'text-[#374151]'}">
							<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
								<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
								<polyline points="22 4 12 14.01 9 11.01" />
							</svg>
							<span>
								{#if lastTestStatus === 'passed'}
									Uji Tool Calling: LULUS ({lastTestLatencyMs ?? 0} ms)
								{:else if lastTestStatus === 'failed'}
									Uji Tool Calling: GAGAL
								{:else}
									Belum diuji Tool Calling
								{/if}
							</span>
						</div>

						<button
							type="button"
							disabled={testing || !primaryProviderId || !primaryModelId.trim()}
							onclick={handleTestSandbox}
							class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] text-xs font-inter font-medium text-[#111111] cursor-pointer disabled:opacity-50"
						>
							<svg class="w-3.5 h-3.5 {testing ? 'animate-spin' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
								<polygon points="5 3 19 12 5 21 5 3" />
							</svg>
							<span>{testing ? 'Menguji...' : 'Uji Tool Calling'}</span>
						</button>
					</div>

					{#if lastTestError}
						<p class="text-[11px] font-inter text-red-700 leading-relaxed">{lastTestError}</p>
					{:else if sandboxResult?.status === 'passed'}
						<p class="text-[11px] font-inter text-[#166534]">
							Model berhasil memanggil schema <code>{sandboxResult.toolNameDetected}</code> tanpa kebocoran <code>owner_id</code>.
						</p>
					{/if}
				</div>
			</div>
		</div>

		<div class="pt-3 border-t border-[#F3F4F6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
			<p class="text-[11px] font-inter text-[#4B5563]">
				Pemakaian token & biaya Copilot otomatis tercatat pada <code>token_usage_logs (feature='copilot')</code> dan tampil di tab <strong>Token & Biaya</strong>.
			</p>
			<button
				type="button"
				disabled={saving}
				onclick={handleSave}
				class="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#0E6B2B] hover:bg-[#0B5522] text-white text-xs sm:text-sm font-inter font-semibold cursor-pointer disabled:opacity-50 shrink-0"
			>
				<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
					<polyline points="17 21 17 13 7 13 7 21" />
					<polyline points="7 3 7 8 15 8" />
				</svg>
				<span>{saving ? 'Menyimpan...' : 'Simpan Konfigurasi Copilot'}</span>
			</button>
		</div>
	{/if}
</section>
