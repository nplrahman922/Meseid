<script lang="ts">
	import {
		ALL_MCP_DOMAIN_OPTIONS,
		type CreateMcpTokenInput,
		type McpAllowedDomain,
		type McpExecutionMode
	} from '../studio.types';

	interface Props {
		open: boolean;
		submitting: boolean;
		errorMessage: string | null;
		onClose: () => void;
		onSubmit: (input: CreateMcpTokenInput) => void;
	}

	let { open, submitting, errorMessage, onClose, onSubmit }: Props = $props();

	let name = $state('Claude Code Laptop');
	let executionMode = $state<McpExecutionMode>('direct_with_undo');
	let allowSensitiveActions = $state(false);
	let selectedDomains = $state<McpAllowedDomain[]>([
		'kb',
		'persona',
		'jam-operasional',
		'kanal',
		'followup'
	]);
	let expiresInDays = $state<string>('never');

	function toggleDomain(domain: McpAllowedDomain) {
		if (selectedDomains.includes(domain)) {
			if (selectedDomains.length === 1) return;
			selectedDomains = selectedDomains.filter((d) => d !== domain);
		} else {
			selectedDomains = [...selectedDomains, domain];
		}
	}

	function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		const trimmed = name.trim();
		if (!trimmed || selectedDomains.length === 0 || submitting) return;
		onSubmit({
			name: trimmed,
			executionMode,
			allowSensitiveActions,
			allowedDomains: selectedDomains,
			expiresInDays: expiresInDays === 'never' ? null : Number(expiresInDays)
		});
	}
</script>

{#if open}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1F2421]/40 backdrop-blur-[2px]"
		role="dialog"
		aria-modal="true"
		aria-labelledby="create-mcp-token-title"
	>
		<div class="w-full max-w-lg rounded-2xl bg-white border border-[#E5E5DF] shadow-xl overflow-hidden">
			<div class="px-5 py-4 border-b border-[#EFEFE9] flex items-center justify-between gap-2 bg-[#FAF9F6]">
				<div class="flex items-center gap-2">
					<svg class="w-4 h-4 text-[#1D5E37]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
					</svg>
					<h3 id="create-mcp-token-title" class="text-sm font-inter font-semibold text-[#1F2421]">
						Buat Token Akses Meseid MCP
					</h3>
				</div>
				<button
					type="button"
					onclick={onClose}
					aria-label="Tutup dialog buat token"
					class="p-1 rounded-lg text-[#6B726D] hover:bg-[#EFEFE9] cursor-pointer"
				>
					<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<line x1="18" y1="6" x2="6" y2="18" />
						<line x1="6" y1="6" x2="18" y2="18" />
					</svg>
				</button>
			</div>

			<form onsubmit={handleSubmit} class="p-5 space-y-4">
				{#if errorMessage}
					<div class="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-xs font-inter text-[#991B1B]">
						{errorMessage}
					</div>
				{/if}

				<div class="space-y-1.5">
					<label for="mcp-token-name" class="block text-xs font-inter font-medium text-[#3D4440]">
						Nama Perangkat atau Klien AI
					</label>
					<input
						id="mcp-token-name"
						type="text"
						bind:value={name}
						required
						maxlength="80"
						placeholder="Mis. Claude Code Laptop, Antigravity Kerja"
						class="w-full px-3 py-2 rounded-xl bg-white border border-[#DCDCD5] text-sm font-inter text-[#1F2421] focus:outline-hidden focus:border-[#1D5E37]"
					/>
				</div>

				<div class="space-y-1.5">
					<span class="block text-xs font-inter font-medium text-[#3D4440]">
						Mode Perubahan Data (Opsi A)
					</span>
					<div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
						<button
							type="button"
							onclick={() => (executionMode = 'direct_with_undo')}
							class="text-left p-3 rounded-xl border transition-colors cursor-pointer {executionMode === 'direct_with_undo'
								? 'bg-[#EEF5F0] border-[#1D5E37]/40'
								: 'bg-[#FAF9F6] border-[#E5E5DF] hover:bg-[#F3F3EE]'}"
						>
							<div class="text-xs font-inter font-semibold text-[#1F2421]">Langsung + Undo</div>
							<p class="mt-0.5 text-[11px] font-inter text-[#525A55] leading-snug">
								Perubahan operasional langsung tersimpan dan bisa di-Undo 1-klik.
							</p>
						</button>

						<button
							type="button"
							onclick={() => (executionMode = 'review_first')}
							class="text-left p-3 rounded-xl border transition-colors cursor-pointer {executionMode === 'review_first'
								? 'bg-[#EEF5F0] border-[#1D5E37]/40'
								: 'bg-[#FAF9F6] border-[#E5E5DF] hover:bg-[#F3F3EE]'}"
						>
							<div class="text-xs font-inter font-semibold text-[#1F2421]">Review Dulu</div>
							<p class="mt-0.5 text-[11px] font-inter text-[#525A55] leading-snug">
								Semua ubahan masuk antrean persetujuan di tab Riwayat &amp; Undo.
							</p>
						</button>
					</div>
				</div>

				<div class="space-y-1.5">
					<span class="block text-xs font-inter font-medium text-[#3D4440]">
						Cakupan Domain yang Diizinkan
					</span>
					<div class="grid grid-cols-2 gap-2">
						{#each ALL_MCP_DOMAIN_OPTIONS as opt}
							{@const checked = selectedDomains.includes(opt.id)}
							<label class="flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-inter cursor-pointer {checked
								? 'bg-[#FAF9F6] border-[#1D5E37]/40 text-[#1F2421] font-medium'
								: 'bg-white border-[#E5E5DF] text-[#6B726D]'}">
								<input
									type="checkbox"
									{checked}
									onchange={() => toggleDomain(opt.id)}
									class="accent-[#1D5E37] rounded cursor-pointer"
								/>
								<span>{opt.label}</span>
							</label>
						{/each}
					</div>
				</div>

				<label class="flex items-start gap-2.5 p-3 rounded-xl bg-[#FAF9F6] border border-[#E5E5DF] cursor-pointer">
					<input
						type="checkbox"
						bind:checked={allowSensitiveActions}
						class="mt-0.5 accent-[#1D5E37] rounded cursor-pointer"
					/>
					<span class="text-xs font-inter text-[#3D4440] leading-relaxed">
						<strong class="font-semibold text-[#1F2421]">Izinkan eksekusi langsung aksi sensitif (Level 2)</strong>
						<span class="block text-[11px] text-[#6B726D]">
							Jika nonaktif (disarankan), pemberian hak admin WA atau mode whitelist selalu menunggu persetujuan di Riwayat &amp; Undo.
						</span>
					</span>
				</label>

				<div class="space-y-1.5">
					<label for="mcp-token-expiry" class="block text-xs font-inter font-medium text-[#3D4440]">
						Masa Berlaku Token
					</label>
					<select
						id="mcp-token-expiry"
						bind:value={expiresInDays}
						class="w-full px-3 py-2 rounded-xl bg-white border border-[#DCDCD5] text-xs font-inter text-[#1F2421] focus:outline-hidden focus:border-[#1D5E37]"
					>
						<option value="never">Tanpa batas waktu (sampai dicabut manual)</option>
						<option value="30">30 hari</option>
						<option value="90">90 hari</option>
						<option value="365">365 hari</option>
					</select>
				</div>

				<div class="pt-2 flex items-center justify-end gap-2">
					<button
						type="button"
						onclick={onClose}
						disabled={submitting}
						class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#DCDCD5] bg-white hover:bg-[#F3F3EE] text-xs font-inter font-medium text-[#3D4440] cursor-pointer"
					>
						<span>Batal</span>
					</button>
					<button
						type="submit"
						disabled={submitting || !name.trim()}
						class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D5E37] hover:bg-[#164A2B] disabled:opacity-50 text-white text-xs font-inter font-medium cursor-pointer"
					>
						<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<polyline points="20 6 9 17 4 12" />
						</svg>
						<span>{submitting ? 'Membuat Token...' : 'Buat Token'}</span>
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
