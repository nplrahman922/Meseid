<script lang="ts">
	import DashboardNavIcon from './icons/DashboardNavIcon.svelte';
	import MeseidBrandLogo from './MeseidBrandLogo.svelte';
	import ThemeSwitcher from './ThemeSwitcher.svelte';

	export interface AdminNavItem {
		id: string;
		label: string;
	}

	interface Props {
		activeTab?: string;
		adminRoleTitle?: string;
		adminRoleSubtitle?: string;
		adminName?: string;
		adminInitials?: string;
		isOpen?: boolean;
		onSelectTab?: (id: string) => void;
		onClose?: () => void;
		onLogout?: () => void;
	}

	let {
		activeTab = 'ringkasan',
		adminRoleTitle = 'System Admin',
		adminRoleSubtitle = 'Operasional · Metadata Saja',
		adminName = 'Admin · Meseid Platform',
		adminInitials = 'AD',
		isOpen = false,
		onSelectTab,
		onClose,
		onLogout
	}: Props = $props();

	const navGroups: Array<{ title: string; items: AdminNavItem[] }> = [
		{
			title: 'PEMANTAUAN',
			items: [
				{ id: 'ringkasan', label: 'Ringkasan' },
				{ id: 'log-error', label: 'Log Error & Alert' }
			]
		},
		{
			title: 'TENANT & AI',
			items: [
				{ id: 'daftar-owner', label: 'Daftar Owner' },
				{ id: 'provider-model-ai', label: 'Provider & Model AI' },
				{ id: 'token-biaya', label: 'Token & Biaya' }
			]
		},
		{
			title: 'TATA KELOLA',
			items: [
				{ id: 'kuota-paket', label: 'Kuota & Paket' },
				{ id: 'penangguhan-akun', label: 'Penangguhan Akun' }
			]
		}
	];

	function handleItemClick(id: string) {
		onSelectTab?.(id);
		onClose?.();
	}
</script>

{#snippet adminSidebarContent(isMobile: boolean)}
	<div class="flex flex-col h-full justify-between">
		<div class="flex-1 min-h-0 overflow-y-auto px-4 pt-5 pb-4 space-y-5">
			<!-- Brand + ADMIN pill -->
			<div class="flex items-center justify-between gap-2 px-1">
				<a href="/dashboard-admin" class="inline-flex items-center gap-2 min-w-0">
					<MeseidBrandLogo class="h-7.5 w-auto block" />
					<span class="px-1.5 py-0.5 rounded-md bg-[#E4ECE7] text-[#1B4332] text-[10px] font-inter font-semibold tracking-wide shrink-0">
						ADMIN
					</span>
				</a>
				{#if isMobile}
					<button
						type="button"
						onclick={onClose}
						class="p-1.5 text-[#525A55] hover:text-[#1F2421] rounded-lg hover:bg-[#E8EAE6] cursor-pointer"
						aria-label="Tutup menu admin"
					>
						<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
							<line x1="18" y1="6" x2="6" y2="18" />
							<line x1="6" y1="6" x2="18" y2="18" />
						</svg>
					</button>
				{/if}
			</div>

			<!-- System Admin Identity Card -->
			<div class="p-3 rounded-xl bg-[#E9EFEA] border border-[#D5E2D9] flex items-start gap-2.5">
				<span class="w-8 h-8 rounded-lg bg-white/85 border border-[#D5E2D9] text-[#1B4332] flex items-center justify-center shrink-0 mt-0.5">
					<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
					</svg>
				</span>
				<div class="min-w-0">
					<div class="font-inter text-[13px] font-semibold text-[#182920] truncate">
						{adminRoleTitle}
					</div>
					<div class="font-inter text-[11px] text-[#4C6356] truncate">
						{adminRoleSubtitle}
					</div>
				</div>
			</div>

			<!-- Grouped Navigation -->
			<div class="space-y-4">
				{#each navGroups as group}
					<div class="space-y-1">
						<div class="px-3 pb-1 text-[10px] font-inter font-semibold tracking-wider text-[#7D8781] uppercase">
							{group.title}
						</div>
						<nav class="space-y-0.5" aria-label={group.title}>
							{#each group.items as item (item.id)}
								{@const isActive = activeTab === item.id}
								<button
									type="button"
									onclick={() => handleItemClick(item.id)}
									class="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-inter transition-colors cursor-pointer {isActive
										? 'bg-[#E4ECE7] text-[#1B4332] font-semibold'
										: 'text-[#3F4944] hover:bg-[#EAECE8] hover:text-[#1B4332]'}"
								>
									<DashboardNavIcon name={item.id} class="w-4 h-4 shrink-0" />
									<span class="truncate">{item.label}</span>
								</button>
							{/each}
						</nav>
					</div>
				{/each}
			</div>
		</div>

		<!-- Footer -->
		<div class="px-4 py-3.5 border-t border-[#E4E6E2] bg-[#F4F5F3] space-y-2.5 shrink-0">
			<ThemeSwitcher variant="admin" compact={true} />
			<div class="flex items-center gap-2.5 min-w-0">
				<span class="w-7 h-7 rounded-full bg-[#1B4332] text-white text-[11px] font-inter font-semibold flex items-center justify-center shrink-0">
					{adminInitials}
				</span>
				<span class="font-inter text-[11.5px] text-[#55615B] truncate">{adminName}</span>
			</div>
			<button
				type="button"
				onclick={onLogout}
				class="font-inter text-xs text-[#55615B] hover:text-[#B91C1C] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
			>
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
					<polyline points="16 17 21 12 16 7" />
					<line x1="21" y1="12" x2="9" y2="12" />
				</svg>
				<span>Keluar dari konsol</span>
			</button>
		</div>
	</div>
{/snippet}

<!-- Desktop Sidebar (Cool Alabaster Slate #F4F5F3) -->
<aside class="hidden md:flex flex-col w-[256px] h-full bg-[#F4F5F3] border-r border-[#E4E6E2] select-none shrink-0">
	{@render adminSidebarContent(false)}
</aside>

<!-- Mobile Drawer Sidebar -->
{#if isOpen}
	<div class="fixed inset-0 z-50 md:hidden flex" role="dialog" aria-modal="true" aria-label="Navigasi Admin">
		<button
			type="button"
			class="fixed inset-0 bg-[#182920]/45 transition-opacity"
			onclick={onClose}
			aria-label="Tutup menu admin"
		></button>
		<div class="relative w-72 max-w-[85vw] h-full bg-[#F4F5F3] shadow-2xl z-10">
			{@render adminSidebarContent(true)}
		</div>
	</div>
{/if}
