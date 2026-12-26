<script lang="ts">
	import type { OwnerMcpTokenSummary } from '../studio.types';
	import { formatAllowedDomainsSummary, formatRelativeTimeId } from '../studio-format.helper';

	interface Props {
		tokens: OwnerMcpTokenSummary[];
		loading: boolean;
		revokingTokenId: string | null;
		onOpenCreate: () => void;
		onRevokeToken: (tokenId: string) => void;
	}

	let { tokens, loading, revokingTokenId, onOpenCreate, onRevokeToken }: Props = $props();

	let confirmRevokeId = $state<string | null>(null);
	let activeTokens = $derived(tokens.filter((t) => t.isActive));
</script>

<div class="rounded-2xl bg-[#FAF9F6] border border-[#E5E5DF] p-5 space-y-4">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<h2 class="text-sm font-inter font-semibold text-[#1F2421]">Token Akses Aktif</h2>
		<span class="text-[11.5px] font-inter text-[#6B726D]">
			Semua perubahan langsung tersinkron &amp; dapat di-Undo
		</span>
	</div>

	{#if loading}
		<div class="py-8 text-center text-xs font-inter text-[#6B726D]">Memuat daftar token...</div>
	{:else if activeTokens.length === 0}
		<div class="rounded-xl bg-white border border-dashed border-[#DCDCD5] py-8 px-4 text-center space-y-2">
			<p class="text-xs font-inter text-[#525A55]">
				Belum ada token akses MCP yang aktif untuk akun ini.
			</p>
			<button
				type="button"
				onclick={onOpenCreate}
				class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#F3F3EE] border border-[#DCDCD5] text-xs font-inter font-medium text-[#1D5E37] cursor-pointer"
			>
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<line x1="12" y1="5" x2="12" y2="19" />
					<line x1="5" y1="12" x2="19" y2="12" />
				</svg>
				<span>Buat Token Pertama</span>
			</button>
		</div>
	{:else}
		<div class="overflow-x-auto">
			<table class="w-full text-left border-collapse">
				<thead>
					<tr class="border-b border-[#E5E5DF] text-[11px] font-inter font-medium text-[#78807A]">
						<th class="pb-2.5 pr-4">Nama Token</th>
						<th class="pb-2.5 pr-4">Prefix</th>
						<th class="pb-2.5 pr-4">Mode Perubahan</th>
						<th class="pb-2.5 pr-4">Cakupan</th>
						<th class="pb-2.5 pr-4">Terakhir Dipakai</th>
						<th class="pb-2.5 text-right">Aksi</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-[#ECECE6] text-[12.5px] font-inter">
					{#each activeTokens as token (token.id)}
						<tr>
							<td class="py-3 pr-4 font-medium text-[#1F2421]">{token.name}</td>
							<td class="py-3 pr-4 font-mono text-xs text-[#6B726D]">{token.tokenPrefix}...</td>
							<td class="py-3 pr-4">
								{#if token.executionMode === 'direct_with_undo'}
									<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#E9F3EC] text-[#1D5E37]">
										Langsung + Undo
									</span>
								{:else}
									<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#EFEFE9] text-[#525A55]">
										Review dulu
									</span>
								{/if}
							</td>
							<td class="py-3 pr-4 text-[#525A55]">
								{formatAllowedDomainsSummary(token.allowedDomains)}
							</td>
							<td class="py-3 pr-4 text-[#6B726D]">
								{formatRelativeTimeId(token.lastUsedAt)}
							</td>
							<td class="py-3 text-right">
								{#if confirmRevokeId === token.id}
									<div class="inline-flex items-center gap-1.5">
										<button
											type="button"
											disabled={revokingTokenId === token.id}
											onclick={() => {
												onRevokeToken(token.id);
												confirmRevokeId = null;
											}}
											class="px-2.5 py-1 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white text-[11px] font-medium cursor-pointer disabled:opacity-50"
										>
											Ya, Cabut
										</button>
										<button
											type="button"
											onclick={() => (confirmRevokeId = null)}
											class="px-2 py-1 rounded-lg border border-[#DCDCD5] bg-white text-[11px] text-[#525A55] cursor-pointer"
										>
											Batal
										</button>
									</div>
								{:else}
									<button
										type="button"
										onclick={() => (confirmRevokeId = token.id)}
										class="inline-flex items-center gap-1 text-xs font-medium text-[#B91C1C] hover:text-[#991B1B] cursor-pointer"
									>
										<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
											<circle cx="12" cy="12" r="10" />
											<line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
										</svg>
										<span>Cabut</span>
									</button>
								{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>
