<script lang="ts">
	import { onMount } from 'svelte';
	import type {
		CreateMcpTokenInput,
		McpClientPreset,
		OwnerMcpTokenSummary
	} from '../studio.types';
	import { buildMcpClientConfigSnippet } from '../studio-format.helper';
	import StudioMcpTokenCreateModal from './StudioMcpTokenCreateModal.svelte';
	import StudioMcpTokenTable from './StudioMcpTokenTable.svelte';

	interface Props {
		businessName: string;
		tokens: OwnerMcpTokenSummary[];
		loadingTokens: boolean;
		creatingToken: boolean;
		revokingTokenId: string | null;
		newlyCreatedToken: { name: string; plainToken: string } | null;
		errorMessage: string | null;
		onCreateToken: (input: CreateMcpTokenInput) => Promise<boolean>;
		onRevokeToken: (tokenId: string) => void;
		onDismissNewToken: () => void;
	}

	let {
		businessName,
		tokens,
		loadingTokens,
		creatingToken,
		revokingTokenId,
		newlyCreatedToken,
		errorMessage,
		onCreateToken,
		onRevokeToken,
		onDismissNewToken
	}: Props = $props();

	let clientPreset = $state<McpClientPreset>('claude-code');
	let endpointUrl = $state('https://meseid.enbee.my.id/api/mcp');
	let modalOpen = $state(false);
	let copiedConfig = $state(false);
	let copiedToken = $state(false);

	onMount(() => {
		if (typeof window !== 'undefined' && window.location?.origin) {
			endpointUrl = `${window.location.origin}/api/mcp`;
		}
	});

	let configSnippet = $derived(
		buildMcpClientConfigSnippet(clientPreset, endpointUrl, newlyCreatedToken?.plainToken)
	);

	async function copyText(text: string, kind: 'config' | 'token') {
		try {
			await navigator.clipboard.writeText(text);
			if (kind === 'config') {
				copiedConfig = true;
				setTimeout(() => (copiedConfig = false), 2000);
			} else {
				copiedToken = true;
				setTimeout(() => (copiedToken = false), 2000);
			}
		} catch {
			// clipboard unavailable
		}
	}

	async function handleModalSubmit(input: CreateMcpTokenInput) {
		const ok = await onCreateToken(input);
		if (ok) modalOpen = false;
	}
</script>

<div class="flex-1 min-h-0 overflow-y-auto px-5 sm:px-8 lg:px-10 py-7 bg-white">
	<div class="max-w-[960px] mx-auto space-y-6">
		<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
			<div class="space-y-1">
				<h1 class="text-xl sm:text-2xl font-inter font-semibold tracking-tight text-[#1F2421]">
					Koneksi Meseid MCP
				</h1>
				<p class="text-[13px] font-inter text-[#6B726D] leading-relaxed max-w-xl">
					Sambungkan Claude Code, Antigravity, atau Cursor ke akun bisnis Anda agar bisa mengubah Knowledge Base, Persona, dan aturan bot tanpa membuka dashboard.
				</p>
			</div>

			<button
				type="button"
				onclick={() => (modalOpen = true)}
				class="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D5E37] hover:bg-[#164A2B] text-white text-xs sm:text-[13px] font-inter font-medium transition-colors cursor-pointer shrink-0"
			>
				<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<line x1="12" y1="5" x2="12" y2="19" />
					<line x1="5" y1="12" x2="19" y2="12" />
				</svg>
				<span>Buat Token Baru</span>
			</button>
		</div>

		{#if newlyCreatedToken}
			<div class="rounded-2xl bg-[#EEF5F0] border border-[#C6DFCD] p-4 sm:p-5 space-y-3">
				<div class="flex items-start justify-between gap-3">
					<div class="space-y-0.5">
						<div class="inline-flex items-center gap-1.5 text-xs font-inter font-semibold text-[#1D5E37]">
							<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
								<polyline points="20 6 9 17 4 12" />
							</svg>
							<span>Token "{newlyCreatedToken.name}" berhasil dibuat</span>
						</div>
						<p class="text-xs font-inter text-[#3D4440]">
							Simpan token ini sekarang. Nilai penuh hanya tampil sekali dan sudah otomatis dimasukkan ke cuplikan konfigurasi di bawah.
						</p>
					</div>
					<button
						type="button"
						onclick={onDismissNewToken}
						aria-label="Sembunyikan token baru"
						class="p-1 rounded-lg text-[#525A55] hover:bg-[#DCECE0] cursor-pointer shrink-0"
					>
						<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<line x1="18" y1="6" x2="6" y2="18" />
							<line x1="6" y1="6" x2="18" y2="18" />
						</svg>
					</button>
				</div>

				<div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
					<code class="flex-1 px-3 py-2 rounded-xl bg-white border border-[#C6DFCD] font-mono text-xs text-[#1F2421] break-all">
						{newlyCreatedToken.plainToken}
					</code>
					<button
						type="button"
						onclick={() => copyText(newlyCreatedToken.plainToken, 'token')}
						class="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1D5E37] hover:bg-[#164A2B] text-white text-xs font-inter font-medium cursor-pointer shrink-0"
					>
						<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							{#if copiedToken}
								<polyline points="20 6 9 17 4 12" />
							{:else}
								<rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
								<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
							{/if}
						</svg>
						<span>{copiedToken ? 'Tersalin' : 'Salin Token'}</span>
					</button>
				</div>
			</div>
		{/if}

		<div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
			<div class="lg:col-span-7 rounded-2xl bg-[#FAF9F6] border border-[#E5E5DF] p-5 flex flex-col justify-between gap-4">
				<div class="space-y-3.5">
					<div class="flex flex-wrap items-center justify-between gap-2">
						<h2 class="text-sm font-inter font-semibold text-[#1F2421]">Cara Sambungkan Cepat</h2>

						<div class="inline-flex items-center p-0.5 rounded-xl bg-[#EFEFE9] border border-[#E5E5DF]">
							{#each [
								{ id: 'claude-code', label: 'Claude Code' },
								{ id: 'antigravity', label: 'Antigravity' },
								{ id: 'cursor', label: 'Cursor' }
							] as preset}
								<button
									type="button"
									onclick={() => (clientPreset = preset.id as McpClientPreset)}
									class="px-2.5 py-1 rounded-lg text-[11.5px] font-inter transition-colors cursor-pointer {clientPreset === preset.id
										? 'bg-white text-[#1F2421] font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.04)]'
										: 'text-[#6B726D] hover:text-[#1F2421]'}"
								>
									{preset.label}
								</button>
							{/each}
						</div>
					</div>

					<pre class="rounded-xl bg-[#F4F4F0] border border-[#E5E5DF] p-3.5 font-mono text-[11.5px] text-[#28302B] leading-relaxed overflow-x-auto whitespace-pre-wrap break-all">{configSnippet}</pre>
				</div>

				<div class="flex flex-wrap items-center justify-between gap-2 pt-1">
					<span class="text-[11.5px] font-inter text-[#6B726D] truncate">
						Endpoint: <span class="font-mono text-[#3D4440]">{endpointUrl}</span>
					</span>
					<button
						type="button"
						onclick={() => copyText(configSnippet, 'config')}
						class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#F3F3EE] border border-[#DCDCD5] text-xs font-inter font-medium text-[#1F2421] transition-colors cursor-pointer"
					>
						<svg class="w-3.5 h-3.5 text-[#525A55]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							{#if copiedConfig}
								<polyline points="20 6 9 17 4 12" />
							{:else}
								<rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
								<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
							{/if}
						</svg>
						<span>{copiedConfig ? 'Tersalin' : 'Salin'}</span>
					</button>
				</div>
			</div>

			<div class="lg:col-span-5 rounded-2xl bg-[#FAF9F6] border border-[#E5E5DF] p-5 space-y-3">
				<h2 class="text-sm font-inter font-semibold text-[#1F2421]">Batasan Keamanan Otomatis</h2>
				<ul class="space-y-2.5 text-[12.5px] font-inter text-[#525A55] leading-relaxed">
					<li class="flex items-start gap-2">
						<span class="w-1.5 h-1.5 rounded-full bg-[#1D5E37] mt-2 shrink-0"></span>
						<span>
							<strong class="font-semibold text-[#1F2421]">Isolasi Akun (RLS):</strong> Token hanya dapat membaca dan mengubah data milik {businessName}.
						</span>
					</li>
					<li class="flex items-start gap-2">
						<span class="w-1.5 h-1.5 rounded-full bg-[#B45309] mt-2 shrink-0"></span>
						<span>
							<strong class="font-semibold text-[#1F2421]">Akses Sensitif (Level 2):</strong> Pemberian hak admin WA atau mode whitelist otomatis meminta persetujuan di tab Riwayat &amp; Undo.
						</span>
					</li>
					<li class="flex items-start gap-2">
						<span class="w-1.5 h-1.5 rounded-full bg-[#6B726D] mt-2 shrink-0"></span>
						<span>
							<strong class="font-semibold text-[#1F2421]">Terkunci Penuh:</strong> Hapus akun, putus koneksi WhatsApp/Telegram, dan tagihan tidak pernah bisa disentuh lewat MCP.
						</span>
					</li>
				</ul>
			</div>
		</div>

		<StudioMcpTokenTable
			{tokens}
			loading={loadingTokens}
			{revokingTokenId}
			onOpenCreate={() => (modalOpen = true)}
			{onRevokeToken}
		/>

		<div class="grid grid-cols-1 md:grid-cols-3 gap-4">
			<div class="rounded-2xl bg-[#FAF9F6] border border-[#E5E5DF] p-4 space-y-1">
				<div class="inline-flex items-center gap-1.5 text-[13px] font-inter font-semibold text-[#1F2421]">
					<svg class="w-4 h-4 text-[#1D5E37]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
						<path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
					</svg>
					<span>Knowledge Base &amp; FAQ</span>
				</div>
				<p class="text-xs font-inter text-[#6B726D] leading-relaxed">
					Baca, tambah, ubah, dan jawab pertanyaan pelanggan tertunda.
				</p>
			</div>

			<div class="rounded-2xl bg-[#FAF9F6] border border-[#E5E5DF] p-4 space-y-1">
				<div class="inline-flex items-center gap-1.5 text-[13px] font-inter font-semibold text-[#1F2421]">
					<svg class="w-4 h-4 text-[#1D5E37]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<circle cx="12" cy="12" r="10" />
						<polyline points="12 6 12 12 16 14" />
					</svg>
					<span>Persona, Model AI &amp; Jam Buka</span>
				</div>
				<p class="text-xs font-inter text-[#6B726D] leading-relaxed">
					Ubah gaya bicara bot, ganti model AI, dan atur tanggal libur.
				</p>
			</div>

			<div class="rounded-2xl bg-[#FAF9F6] border border-[#E5E5DF] p-4 space-y-1">
				<div class="inline-flex items-center gap-1.5 text-[13px] font-inter font-semibold text-[#1F2421]">
					<svg class="w-4 h-4 text-[#1D5E37]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
					</svg>
					<span>Moderasi &amp; Akses Kanal</span>
				</div>
				<p class="text-xs font-inter text-[#6B726D] leading-relaxed">
					Filter kata kasar, blokir nomor WA, dan atur hak akses asisten.
				</p>
			</div>
		</div>
	</div>
</div>

<StudioMcpTokenCreateModal
	open={modalOpen}
	submitting={creatingToken}
	{errorMessage}
	onClose={() => (modalOpen = false)}
	onSubmit={handleModalSubmit}
/>
