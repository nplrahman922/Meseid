<script lang="ts">
	import { goto } from '$app/navigation';
	import DashboardNavIcon from './icons/DashboardNavIcon.svelte';
	import { setThemePreference } from '../lib/theme/theme.store';
	import type { ThemePreference } from '../lib/theme/theme.types';

	interface JumpItem {
		id: string;
		label: string;
		group: string;
		keywords: string;
		href?: string;
		proOnly?: boolean;
		themeMode?: ThemePreference;
	}

	interface Props {
		open: boolean;
		isPro: boolean;
		onSelectTab: (tabId: string) => void;
		onClose: () => void;
	}

	let { open, isPro, onSelectTab, onClose }: Props = $props();

	let query = $state('');

	const items: JumpItem[] = [
		{ id: 'beranda', label: 'Beranda', group: 'Operasional', keywords: 'ringkasan home dashboard' },
		{ id: 'kanal', label: 'Kanal', group: 'Operasional', keywords: 'whatsapp telegram moderasi blokir akses' },
		{ id: 'knowledge-base', label: 'Knowledge Base', group: 'Operasional', keywords: 'faq produk menu katalog sheet' },
		{ id: 'persona-bot', label: 'Persona Bot', group: 'Operasional', keywords: 'gaya bicara model ai sapaan' },
		{ id: 'jam-operasional', label: 'Jam Operasional', group: 'Operasional', keywords: 'jam buka tutup libur' },
		{ id: 'prospek', label: 'Prospek & Follow-Up', group: 'Pertumbuhan & AI', keywords: 'lead recovery follow up otomatis anti spam', proOnly: true },
		{ id: 'studio', label: 'Mesi Studio & Koneksi MCP', group: 'Pertumbuhan & AI', keywords: 'claude code antigravity cursor mcp copilot token', href: '/studio', proOnly: true },
		{ id: 'keuangan', label: 'Keuangan', group: 'Bisnis', keywords: 'kas jurnal laba rugi neraca transaksi', proOnly: true },
		{ id: 'dokumen', label: 'Dokumen', group: 'Bisnis', keywords: 'pdf excel invoice drive laporan', proOnly: true },
		{ id: 'jadwal', label: 'Jadwal', group: 'Bisnis', keywords: 'calendar booking pengingat agenda' },
		{ id: 'langganan', label: 'Langganan', group: 'Bisnis', keywords: 'pro billing topup midtrans paket' },
		{ id: 'pengaturan', label: 'Pengaturan', group: 'Bisnis', keywords: 'profil bisnis timezone ekspor data' },
		{ id: 'theme-light', label: 'Tema Terang (Warm Paper)', group: 'Tampilan', keywords: 'tema theme light terang siang mode', themeMode: 'light' },
		{ id: 'theme-dark', label: 'Tema Gelap (Night Theme)', group: 'Tampilan', keywords: 'tema theme dark night malam gelap mode', themeMode: 'dark' },
		{ id: 'theme-system', label: 'Tema Ikut Sistem OS', group: 'Tampilan', keywords: 'tema theme system sistem otomatis auto os mode', themeMode: 'system' }
	];

	let filtered = $derived.by(() => {
		const q = query.trim().toLowerCase();
		if (!q) return items;
		return items.filter(
			(i) =>
				i.label.toLowerCase().includes(q) ||
				i.group.toLowerCase().includes(q) ||
				i.keywords.includes(q)
		);
	});

	$effect(() => {
		if (open) query = '';
	});

	function handlePick(item: JumpItem) {
		onClose();
		if (item.themeMode) {
			setThemePreference(item.themeMode);
			return;
		}
		if (item.href) {
			goto(item.href);
			return;
		}
		onSelectTab(item.id);
	}
</script>

{#if open}
	<div
		class="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4 bg-[#1F2421]/35 backdrop-blur-[2px]"
		role="dialog"
		aria-modal="true"
		aria-label="Pencarian cepat menu Meseid"
	>
		<button
			type="button"
			class="fixed inset-0"
			onclick={onClose}
			aria-label="Tutup pencarian cepat"
		></button>

		<div class="relative z-10 w-full max-w-lg rounded-2xl bg-white border border-[#E5E5DF] shadow-2xl overflow-hidden">
			<div class="px-4 py-3 border-b border-[#EFEFE9] flex items-center gap-2.5 bg-[#FAF9F6]">
				<svg class="w-4 h-4 text-[#6B726D] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<circle cx="11" cy="11" r="8" />
					<line x1="21" y1="21" x2="16.65" y2="16.65" />
				</svg>
				<input
					type="text"
					bind:value={query}
					placeholder="Cari menu, prospek, Knowledge Base, atau Mesi Studio..."
					class="flex-1 bg-transparent text-sm font-inter text-[#1F2421] placeholder:text-[#8A918C] focus:outline-hidden"
				/>
				<button
					type="button"
					onclick={onClose}
					class="px-2 py-0.5 rounded-md bg-white border border-[#E5E5DF] text-[10.5px] font-mono text-[#6B726D] cursor-pointer"
				>
					ESC
				</button>
			</div>

			<div class="max-h-80 overflow-y-auto p-2 space-y-0.5">
				{#if filtered.length === 0}
					<div class="py-8 text-center text-xs font-inter text-[#78807A]">
						Menu tidak ditemukan.
					</div>
				{:else}
					{#each filtered as item (item.id)}
						<button
							type="button"
							onclick={() => handlePick(item)}
							class="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-[#FAF9F6] text-left transition-colors cursor-pointer"
						>
							<span class="flex items-center gap-3 min-w-0">
								<span class="w-7 h-7 rounded-lg bg-[#F4F4EF] text-[#1D5E37] flex items-center justify-center shrink-0">
									<DashboardNavIcon name={item.id} class="w-4 h-4" />
								</span>
								<span class="min-w-0">
									<span class="block text-[13px] font-inter font-medium text-[#1F2421] truncate">
										{item.label}
									</span>
									<span class="block text-[11px] font-inter text-[#78807A]">{item.group}</span>
								</span>
							</span>

							{#if item.proOnly && !isPro}
								<span class="px-2 py-0.5 rounded-md bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] text-[10px] font-inter font-medium">
									Pro
								</span>
							{:else if item.href}
								<span class="px-2 py-0.5 rounded-md bg-[#EAEFE9] text-[#1D5E37] text-[10px] font-inter font-medium">
									MCP
								</span>
							{/if}
						</button>
					{/each}
				{/if}
			</div>
		</div>
	</div>
{/if}
