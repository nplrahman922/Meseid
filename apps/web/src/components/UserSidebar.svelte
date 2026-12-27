<script lang="ts">
	export interface NavItem {
		id: string;
		label: string;
		icon: string;
		badge?: string;
		proOnly?: boolean;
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

	const group1: NavItem[] = [
		{ id: 'beranda', label: 'Beranda', icon: '/panel/dokumen.svg' },
		{ id: 'kanal', label: 'Kanal', icon: '/panel/kanal.svg' },
		{ id: 'knowledge-base', label: 'Knowledge Base', icon: '/panel/knowlede-base.svg' },
		{ id: 'persona-bot', label: 'Persona Bot', icon: '/panel/persona-bot.svg' },
		{ id: 'jam-operasional', label: 'Jam Operasional', icon: '/panel/jam-operasional.svg' },
		{ id: 'prospek', label: 'Prospek & Follow-Up', icon: '/panel/kanal.svg', proOnly: true },
		{ id: 'keuangan', label: 'Keuangan', icon: '/panel/keuangan.svg', proOnly: true }
	];

	const group2: NavItem[] = [
		{ id: 'dokumen', label: 'Dokumen', icon: '/panel/dokumen.svg', proOnly: true },
		{ id: 'jadwal', label: 'Jadwal', icon: '/panel/jam-operasional.svg' },
		{ id: 'langganan', label: 'Langganan', icon: '/panel/langganan.svg' },
		{ id: 'pengaturan', label: 'Pengaturan', icon: '/panel/pengaturan.svg' }
	];

	function isLockedItem(item: NavItem): boolean {
		return Boolean(item.proOnly && !isPro);
	}

	function handleItemClick(item: NavItem) {
		if (onSelectTab) {
			onSelectTab(item.id);
		}
		if (onClose) {
			onClose();
		}
	}
</script>

{#snippet navButton(item: NavItem)}
	{@const locked = isLockedItem(item)}
	{@const isActive = activeTab === item.id}
	<button
		type="button"
		onclick={() => handleItemClick(item)}
		title={locked ? `${item.label} terkunci — khusus Paket Pro` : item.label}
		aria-label={locked ? `${item.label} (Terkunci, khusus Paket Pro)` : item.label}
		class="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-inter transition-all duration-150 cursor-pointer {locked
			? isActive
				? 'bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A] font-medium'
				: 'text-[#6B7280] hover:bg-[#FFFBEB] hover:text-[#92400E]'
			: isActive
				? 'bg-[#E8F9E6] text-[#0E6B2B] font-semibold'
				: 'text-[#111111] hover:bg-[#F3F4F6] hover:text-[#0E6B2B]'}"
	>
		<span class="flex items-center gap-3.5 min-w-0">
			<span class="w-5 h-5 flex items-center justify-center shrink-0">
				<img
					src={item.icon}
					alt=""
					class="w-4.5 h-4.5 object-contain"
					style={locked
						? 'filter: grayscale(1) opacity(0.5);'
						: isActive
							? ''
							: 'filter: grayscale(1) opacity(0.85);'}
				/>
			</span>
			<span class="truncate">{item.label}</span>
		</span>

		{#if locked}
			<span
				class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] text-[10px] font-semibold shrink-0"
				aria-hidden="true"
			>
				<svg
					class="w-3 h-3"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<path d="M2 18h20" />
					<path d="M4 15l2-9 6 4 6-4 2 9H4z" />
				</svg>
				<svg
					class="w-3 h-3"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
					<path d="M7 11V7a5 5 0 0 1 10 0v4" />
				</svg>
			</span>
		{/if}
	</button>
{/snippet}

<!-- Desktop Sidebar (Fixed left) -->
<aside
	class="hidden md:flex flex-col w-64 min-h-screen bg-white border-r border-[#E5E7EB] px-5 py-6 justify-between select-none shrink-0"
>
	<!-- Top Section: Brand + Business Card + Navigation -->
	<div class="space-y-6">
		<!-- Horizontal Logo (Tinggi mark 40px sesuai panduan fondasi merek) -->
		<a href="/dashboard" class="block">
			<img
				src="/panel/logo_horizontal.svg"
				alt="Meseid"
				class="h-9 w-auto object-contain block"
			/>
		</a>

		<!-- Business Owner Card (Matching sidebar-users.png: bg #E8F9E6, rounded 12px) -->
		<div class="p-3.5 rounded-xl bg-[#E8F9E6] space-y-0.5">
			<div class="font-inter text-sm font-semibold text-[#111111]">
				{businessName}
			</div>
			<div class="font-inter text-xs text-[#6B7280]">
				{businessRole}
			</div>
		</div>

		<!-- Nav Group 1 -->
		<nav class="space-y-1" aria-label="Main navigation">
			{#each group1 as item}
				{@render navButton(item)}
			{/each}
		</nav>

		<!-- Divider Gap between groups -->
		<div class="pt-2 space-y-1">
			<!-- Mesi Studio Full-Page Workspace Link -->
			<a
				href="/studio"
				title={isPro ? 'Mesi Studio & Koneksi MCP' : 'Mesi Studio terkunci — khusus Paket Pro'}
				class="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-inter transition-all duration-150 {isPro
					? 'text-[#111111] hover:bg-[#F3F4F6] hover:text-[#0E6B2B]'
					: 'text-[#6B7280] hover:bg-[#FFFBEB] hover:text-[#92400E]'}"
			>
				<span class="flex items-center gap-3.5 min-w-0">
					<span class="w-5 h-5 flex items-center justify-center shrink-0">
						<svg class="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<rect x="3" y="3" width="18" height="14" rx="2" />
							<path d="M8 21h8" />
							<path d="M12 17v4" />
							<path d="M8 10h8" />
						</svg>
					</span>
					<span class="truncate">Mesi Studio</span>
				</span>
				{#if isPro}
					<span class="px-1.5 py-0.5 rounded-md bg-[#E8F9E6] text-[#0E6B2B] text-[10px] font-semibold shrink-0">
						MCP
					</span>
				{:else}
					<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] text-[10px] font-semibold shrink-0" aria-hidden="true">
						<svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
							<rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
							<path d="M7 11V7a5 5 0 0 1 10 0v4" />
						</svg>
					</span>
				{/if}
			</a>

			<!-- Nav Group 2 -->
			<nav class="space-y-1" aria-label="Secondary navigation">
				{#each group2 as item}
					{@render navButton(item)}
				{/each}
			</nav>
		</div>
	</div>

	<!-- Bottom Section: User Info + Logout -->
	<div class="pt-6 border-t border-[#E5E7EB]/60 space-y-1">
		<div class="font-inter text-xs text-[#6B7280]">
			{userName} · {userRole}
		</div>
		<button
			type="button"
			onclick={onLogout}
			class="font-inter text-xs text-[#6B7280] hover:text-[#EF4444] transition-colors flex items-center gap-1.5 cursor-pointer focus:outline-hidden"
		>
			<span>Keluar dari akun</span>
			<svg
				class="w-3.5 h-3.5"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
			>
				<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
				<polyline points="16 17 21 12 16 7" />
				<line x1="21" y1="12" x2="9" y2="12" />
			</svg>
		</button>
	</div>
</aside>

<!-- Mobile Drawer Sidebar (When isOpen is true) -->
{#if isOpen}
	<div
		class="fixed inset-0 z-50 md:hidden flex"
		role="dialog"
		aria-modal="true"
		aria-labelledby="mobile-sidebar-title"
	>
		<!-- Backdrop -->
		<button
			type="button"
			class="fixed inset-0 bg-neutral-900/60 backdrop-blur-xs transition-opacity duration-200"
			onclick={onClose}
			aria-label="Close menu backdrop"
		></button>

		<!-- Drawer Container -->
		<div
			class="relative w-72 max-w-[85vw] h-full bg-white shadow-2xl flex flex-col justify-between p-6 z-10 overflow-y-auto animate-in slide-in-from-left duration-200"
		>
			<div class="space-y-6">
				<!-- Header with Logo and Close 'X' -->
				<div class="flex items-center justify-between">
					<img
						src="/panel/logo_horizontal.svg"
						alt="Meseid"
						class="h-8 w-auto object-contain block"
					/>
					<button
						type="button"
						onclick={onClose}
						class="p-1.5 text-neutral-500 hover:text-black rounded-lg hover:bg-neutral-100"
						aria-label="Close sidebar"
					>
						<svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
							<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
						</svg>
					</button>
				</div>

				<!-- Business Card -->
				<div class="p-3.5 rounded-xl bg-[#E8F9E6] space-y-0.5">
					<div class="font-inter text-sm font-semibold text-[#111111]">
						{businessName}
					</div>
					<div class="font-inter text-xs text-[#6B7280]">
						{businessRole}
					</div>
				</div>

				<!-- Mobile Nav Group 1 -->
				<nav class="space-y-1">
					{#each group1 as item}
						{@render navButton(item)}
					{/each}
				</nav>

				<!-- Mobile Nav Group 2 -->
				<div class="pt-2 space-y-1">
					<a
						href="/studio"
						onclick={onClose}
						class="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-inter transition-all duration-150 {isPro
							? 'text-[#111111] hover:bg-[#F3F4F6] hover:text-[#0E6B2B]'
							: 'text-[#6B7280] hover:bg-[#FFFBEB] hover:text-[#92400E]'}"
					>
						<span class="flex items-center gap-3.5 min-w-0">
							<span class="w-5 h-5 flex items-center justify-center shrink-0">
								<svg class="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
									<rect x="3" y="3" width="18" height="14" rx="2" />
									<path d="M8 21h8" />
									<path d="M12 17v4" />
									<path d="M8 10h8" />
								</svg>
							</span>
							<span class="truncate">Mesi Studio</span>
						</span>
						{#if isPro}
							<span class="px-1.5 py-0.5 rounded-md bg-[#E8F9E6] text-[#0E6B2B] text-[10px] font-semibold shrink-0">
								MCP
							</span>
						{/if}
					</a>

					<nav class="space-y-1">
						{#each group2 as item}
							{@render navButton(item)}
						{/each}
					</nav>
				</div>
			</div>

			<!-- Mobile Bottom Logout -->
			<div class="pt-6 border-t border-[#E5E7EB] space-y-1">
				<div class="font-inter text-xs text-[#6B7280]">
					{userName} · {userRole}
				</div>
				<button
					type="button"
					onclick={onLogout}
					class="font-inter text-xs text-[#6B7280] hover:text-[#EF4444] transition-colors flex items-center gap-1.5"
				>
					<span>Keluar dari akun</span>
					<svg
						class="w-3.5 h-3.5"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
					>
						<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
						<polyline points="16 17 21 12 16 7" />
						<line x1="21" y1="12" x2="9" y2="12" />
					</svg>
				</button>
			</div>
		</div>
	</div>
{/if}
