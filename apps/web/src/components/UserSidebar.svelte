<script lang="ts">
	import DashboardNavIcon from './icons/DashboardNavIcon.svelte';
	import MeseidBrandLogo from './MeseidBrandLogo.svelte';
	import ThemeSwitcher from './ThemeSwitcher.svelte';

	export interface NavItem {
		id: string;
		label: string;
		proOnly?: boolean;
		href?: string;
		pill?: string;
	}

	interface Props {
		activeTab?: string;
		businessName?: string;
		businessRole?: string;
		userName?: string;
		userRole?: string;
		isPro?: boolean;
		isOpen?: boolean;
		onSelectTab?: (id: string) => void;
		onClose?: () => void;
		onLogout?: () => void;
	}

	let {
		activeTab = 'beranda',
		businessName = 'Bisnis Saya',
		businessRole = 'Owner · Pemilik usaha',
		userName = 'Pemilik Usaha',
		userRole = 'Owner',
		isPro = false,
		isOpen = false,
		onSelectTab,
		onClose,
		onLogout
	}: Props = $props();

	const navGroups: Array<{ title: string; items: NavItem[] }> = [
		{
			title: 'OPERASIONAL',
			items: [
				{ id: 'beranda', label: 'Beranda' },
				{ id: 'kanal', label: 'Kanal' },
				{ id: 'knowledge-base', label: 'Knowledge Base' },
				{ id: 'persona-bot', label: 'Persona Bot' },
				{ id: 'jam-operasional', label: 'Jam Operasional' }
			]
		},
		{
			title: 'PERTUMBUHAN & AI',
			items: [
				{ id: 'prospek', label: 'Prospek & Follow-Up', proOnly: true },
				{ id: 'studio', label: 'Mesi Studio', href: '/studio', pill: 'MCP', proOnly: true }
			]
		},
		{
			title: 'BISNIS',
			items: [
				{ id: 'keuangan', label: 'Keuangan', proOnly: true },
				{ id: 'dokumen', label: 'Dokumen', proOnly: true },
				{ id: 'jadwal', label: 'Jadwal' },
				{ id: 'langganan', label: 'Langganan' },
				{ id: 'pengaturan', label: 'Pengaturan' }
			]
		}
	];

	function isLockedItem(item: NavItem): boolean {
		return Boolean(item.proOnly && !isPro);
	}

	function handleItemClick(item: NavItem) {
		onSelectTab?.(item.id);
		onClose?.();
	}
</script>

{#snippet navEntry(item: NavItem)}
	{@const locked = isLockedItem(item)}
	{@const isActive = activeTab === item.id}
	{#if item.href}
		<a
			href={item.href}
			onclick={onClose}
			title={locked ? `${item.label} terkunci — khusus Paket Pro` : item.label}
			class="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[13px] font-inter transition-colors {locked
				? 'text-[#78807A] hover:bg-[#FFFBEB] hover:text-[#92400E]'
				: 'text-[#3D4440] hover:bg-[#F1F1EB] hover:text-[#1D5E37]'}"
		>
			<span class="flex items-center gap-2.5 min-w-0">
				<DashboardNavIcon name={item.id} class="w-4 h-4 shrink-0" />
				<span class="truncate">{item.label}</span>
			</span>
			{#if locked}
				<span class="inline-flex items-center px-1.5 py-0.5 rounded-md bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309]" aria-hidden="true">
					<svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
						<path d="M7 11V7a5 5 0 0 1 10 0v4" />
					</svg>
				</span>
			{:else if item.pill}
				<span class="px-1.5 py-0.5 rounded-md bg-[#EAEFE9] text-[#1D5E37] text-[10px] font-semibold shrink-0">
					{item.pill}
				</span>
			{/if}
		</a>
	{:else}
		<button
			type="button"
			onclick={() => handleItemClick(item)}
			title={locked ? `${item.label} terkunci — khusus Paket Pro` : item.label}
			aria-label={locked ? `${item.label} (Terkunci, khusus Paket Pro)` : item.label}
			class="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[13px] font-inter transition-colors cursor-pointer {locked
				? isActive
					? 'bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A] font-medium'
					: 'text-[#78807A] hover:bg-[#FFFBEB] hover:text-[#92400E]'
				: isActive
					? 'bg-[#EAEFE9] text-[#1D5E37] font-semibold'
					: 'text-[#3D4440] hover:bg-[#F1F1EB] hover:text-[#1D5E37]'}"
		>
			<span class="flex items-center gap-2.5 min-w-0">
				<DashboardNavIcon name={item.id} class="w-4 h-4 shrink-0" />
				<span class="truncate">{item.label}</span>
			</span>
			{#if locked}
				<span class="inline-flex items-center px-1.5 py-0.5 rounded-md bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] shrink-0" aria-hidden="true">
					<svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
						<path d="M7 11V7a5 5 0 0 1 10 0v4" />
					</svg>
				</span>
			{/if}
		</button>
	{/if}
{/snippet}

{#snippet sidebarContent(isMobile: boolean)}
	<div class="flex flex-col h-full justify-between">
		<div class="flex-1 min-h-0 overflow-y-auto px-4 pt-5 pb-4 space-y-5">
			<div class="flex items-center justify-between gap-2 px-1">
				<a href="/dashboard" class="block">
					<MeseidBrandLogo class="h-8 w-auto block" />
				</a>
				{#if isMobile}
					<button
						type="button"
						onclick={onClose}
						class="p-1.5 text-[#525A55] hover:text-[#1F2421] rounded-lg hover:bg-[#EFEFE9] cursor-pointer"
						aria-label="Tutup menu"
					>
						<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
							<line x1="18" y1="6" x2="6" y2="18" />
							<line x1="6" y1="6" x2="18" y2="18" />
						</svg>
					</button>
				{/if}
			</div>

			<!-- Business Identity Card (Warm Paper v2) -->
			<div class="p-3 rounded-xl bg-white border border-[#E5E5DF] space-y-1">
				<div class="flex items-center justify-between gap-2">
					<div class="font-inter text-[13px] font-semibold text-[#1F2421] truncate">
						{businessName}
					</div>
					<span class="px-1.5 py-0.5 rounded-md text-[10px] font-inter font-semibold shrink-0 {isPro
						? 'bg-[#EAEFE9] text-[#1D5E37]'
						: 'bg-[#F3F3EE] text-[#6B726D]'}">
						{isPro ? 'Pro' : 'Gratis'}
					</span>
				</div>
				<div class="font-inter text-[11.5px] text-[#78807A] truncate">{businessRole}</div>
			</div>

			<!-- Grouped Navigation -->
			<div class="space-y-4">
				{#each navGroups as group}
					<div class="space-y-1">
						<div class="px-3 pb-1 text-[10px] font-inter font-semibold tracking-wider text-[#8A918C] uppercase">
							{group.title}
						</div>
						<nav class="space-y-0.5" aria-label={group.title}>
							{#each group.items as item (item.id)}
								{@render navEntry(item)}
							{/each}
						</nav>
					</div>
				{/each}
			</div>
		</div>

		<!-- Footer -->
		<div class="px-4 py-3.5 border-t border-[#EAEAE4] bg-[#FAF9F6] space-y-2.5 shrink-0">
			<ThemeSwitcher variant="owner" compact={true} />
			<div class="space-y-1.5">
				<div class="font-inter text-[11.5px] text-[#6B726D] truncate">
					{userName} · {userRole}
				</div>
				<button
					type="button"
					onclick={onLogout}
					class="font-inter text-xs text-[#6B726D] hover:text-[#B91C1C] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
				>
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
						<polyline points="16 17 21 12 16 7" />
						<line x1="21" y1="12" x2="9" y2="12" />
					</svg>
					<span>Keluar dari akun</span>
				</button>
			</div>
		</div>
	</div>
{/snippet}

<!-- Desktop Sidebar (Warm Alabaster #FAF9F6) -->
<aside class="hidden md:flex flex-col w-[256px] h-full bg-[#FAF9F6] border-r border-[#EAEAE4] select-none shrink-0">
	{@render sidebarContent(false)}
</aside>

<!-- Mobile Drawer Sidebar -->
{#if isOpen}
	<div class="fixed inset-0 z-50 md:hidden flex" role="dialog" aria-modal="true" aria-label="Navigasi Dashboard">
		<button
			type="button"
			class="fixed inset-0 bg-[#1F2421]/45 transition-opacity"
			onclick={onClose}
			aria-label="Tutup menu"
		></button>
		<div class="relative w-72 max-w-[85vw] h-full bg-[#FAF9F6] shadow-2xl z-10">
			{@render sidebarContent(true)}
		</div>
	</div>
{/if}
