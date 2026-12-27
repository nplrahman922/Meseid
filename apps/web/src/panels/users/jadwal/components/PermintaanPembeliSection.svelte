<script lang="ts">
	import type { OrderInquiry } from '../jadwal.types';

	interface Props {
		inquiries?: OrderInquiry[];
		onAction?: (inquiryId: string, action: string) => void;
		onCleanupCompleted?: () => Promise<void> | void;
	}

	let { inquiries = [], onAction, onCleanupCompleted }: Props = $props();

	type QueueTab = 'active' | 'approved' | 'rejected' | 'all';
	const PAGE_SIZE = 6;

	let activeTab = $state<QueueTab>('active');
	let searchQuery = $state('');
	let currentPage = $state(1);
	let showCleanupConfirm = $state(false);
	let isCleaning = $state(false);

	function isPastSlot(item: OrderInquiry): boolean {
		const endMs = new Date(item.requestedEndAt || item.requestedStartAt).getTime();
		return Number.isFinite(endMs) && endMs < Date.now();
	}

	function canDeleteFromQueue(item: OrderInquiry): boolean {
		return (
			item.status === 'approved' ||
			item.status === 'rejected' ||
			item.status === 'cancelled' ||
			isPastSlot(item)
		);
	}

	let pendingItems = $derived(
		inquiries.filter((i) => i.status === 'pending' || i.status === 'negotiating')
	);
	let approvedItems = $derived(inquiries.filter((i) => i.status === 'approved'));
	let rejectedItems = $derived(
		inquiries.filter((i) => i.status === 'rejected' || i.status === 'cancelled')
	);
	let cleanableCount = $derived(inquiries.filter((i) => canDeleteFromQueue(i)).length);
	let pendingCollisions = $derived(
		inquiries.filter((i) => i.hasCollision && i.status === 'pending')
	);

	let tabFiltered = $derived.by(() => {
		if (activeTab === 'active') return pendingItems;
		if (activeTab === 'approved') return approvedItems;
		if (activeTab === 'rejected') return rejectedItems;
		return inquiries;
	});

	let filteredInquiries = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		if (!q) return tabFiltered;
		return tabFiltered.filter(
			(i) =>
				i.customerName.toLowerCase().includes(q) ||
				i.orderSummary.toLowerCase().includes(q) ||
				i.slotDate.toLowerCase().includes(q)
		);
	});

	let totalPages = $derived(Math.max(1, Math.ceil(filteredInquiries.length / PAGE_SIZE)));
	let safePage = $derived(Math.min(currentPage, totalPages));
	let pagedInquiries = $derived(
		filteredInquiries.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
	);

	function selectTab(tab: QueueTab) {
		activeTab = tab;
		currentPage = 1;
	}

	function handleActionClick(id: string, action: string) {
		onAction?.(id, action);
	}

	async function executeCleanup() {
		if (!onCleanupCompleted || isCleaning) return;
		isCleaning = true;
		try {
			await onCleanupCompleted();
			showCleanupConfirm = false;
			currentPage = 1;
		} finally {
			isCleaning = false;
		}
	}
</script>

<div class="space-y-4">
	<!-- Section Title & Cleanup Trigger -->
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div>
			<h2 class="text-xl sm:text-2xl font-inter font-normal text-[#1F2421] tabular-nums tracking-wide">
				Antrean Permohonan Reservasi
			</h2>
			<p class="text-xs font-inter text-[#6B726D] mt-0.5">
				Ditampilkan {PAGE_SIZE} permohonan per halaman agar tetap ringkas meski antrean ramai.
			</p>
		</div>

		{#if cleanableCount > 0 && onCleanupCompleted}
			<button
				type="button"
				onclick={() => (showCleanupConfirm = !showCleanupConfirm)}
				class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-[#E5E5DF] bg-white text-[#4B5563] hover:text-red-600 hover:border-red-200 hover:bg-red-50/40 transition-colors cursor-pointer"
			>
				<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<polyline points="3 6 5 6 21 6" />
					<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
				</svg>
				<span>Bersihkan selesai &amp; lewat ({cleanableCount})</span>
			</button>
		{/if}
	</div>

	<!-- Inline Cleanup Confirmation -->
	{#if showCleanupConfirm}
		<div class="bg-red-50/70 border border-red-200 rounded-xl px-4 py-3 text-xs text-red-900 flex flex-wrap items-center justify-between gap-3">
			<span>
				Hapus <strong>{cleanableCount}</strong> permohonan yang sudah diproses atau lewat tanggal dari daftar antrean? Agenda yang sudah disetujui di kalender tetap tersimpan aman.
			</span>
			<div class="flex items-center gap-2 shrink-0">
				<button
					type="button"
					disabled={isCleaning}
					onclick={() => (showCleanupConfirm = false)}
					class="px-3 py-1.5 rounded-lg bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 cursor-pointer"
				>
					Batal
				</button>
				<button
					type="button"
					disabled={isCleaning}
					onclick={executeCleanup}
					class="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-medium cursor-pointer disabled:opacity-50"
				>
					{isCleaning ? 'Membersihkan...' : 'Ya, Bersihkan'}
				</button>
			</div>
		</div>
	{/if}

	<!-- Status Filter Tabs & Optional Search -->
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div class="flex flex-wrap items-center gap-1.5 text-xs">
			{#each [
				{ id: 'active', label: 'Perlu Ditinjau', count: pendingItems.length },
				{ id: 'approved', label: 'Disetujui', count: approvedItems.length },
				{ id: 'rejected', label: 'Ditolak / Batal', count: rejectedItems.length },
				{ id: 'all', label: 'Semua', count: inquiries.length }
			] as tab}
				<button
					type="button"
					onclick={() => selectTab(tab.id as QueueTab)}
					class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition-colors cursor-pointer {activeTab === tab.id
						? 'bg-[#1D5E37] text-white border-[#1D5E37] font-medium'
						: 'bg-white text-[#4B5563] border-[#E5E5DF] hover:bg-[#FAF9F6]'}"
				>
					<span>{tab.label}</span>
					<span class="px-1.5 py-0.2 rounded-full text-[10px] {activeTab === tab.id ? 'bg-white/20 text-white' : 'bg-[#F3F3EE] text-[#4B5563]'}">
						{tab.count}
					</span>
				</button>
			{/each}
		</div>

		{#if tabFiltered.length > PAGE_SIZE || searchQuery}
			<div class="relative w-full sm:w-56">
				<svg class="w-3.5 h-3.5 text-[#8A918C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<circle cx="11" cy="11" r="8" />
					<line x1="21" y1="21" x2="16.65" y2="16.65" />
				</svg>
				<input
					type="text"
					bind:value={searchQuery}
					oninput={() => (currentPage = 1)}
					placeholder="Cari nama / pesanan..."
					class="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#E5E5DF] rounded-xl focus:outline-none focus:ring-1 focus:ring-[#1D5E37]"
				/>
			</div>
		{/if}
	</div>

	<!-- Collision Alert Banner -->
	{#if pendingCollisions.length > 0 && (activeTab === 'active' || activeTab === 'all')}
		<div class="bg-[#FEFCE8] border border-[#FEF08A] rounded-xl px-4 py-3 text-xs text-[#854D0E] flex items-start gap-2.5 leading-relaxed">
			<svg class="w-4 h-4 text-amber-600 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
				<line x1="12" y1="9" x2="12" y2="13" />
				<line x1="12" y1="17" x2="12.01" y2="17" />
			</svg>
			<span>
				<strong>{pendingCollisions.length} permohonan terindikasi bentrok:</strong> {pendingCollisions[0]?.collisionDetail || 'Mohon tinjau ketersediaan slot sebelum menyetujui.'}
			</span>
		</div>
	{/if}

	{#if pagedInquiries.length === 0}
		<div class="bg-white rounded-2xl border border-[#E5E5DF] p-8 text-center text-[#6B726D] space-y-2.5">
			<div class="w-11 h-11 mx-auto rounded-full bg-[#F3F3EE] flex items-center justify-center text-[#6B726D]">
				<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
					<path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
				</svg>
			</div>
			<h3 class="text-sm font-semibold text-[#1F2421]">
				{#if searchQuery}
					Tidak Ada Permohonan yang Cocok
				{:else if activeTab === 'active'}
					Tidak Ada Permohonan Menunggu
				{:else}
					Belum Ada Riwayat pada Kategori Ini
				{/if}
			</h3>
			<p class="text-xs text-[#6B726D] max-w-md mx-auto">
				{#if activeTab === 'active' && approvedItems.length > 0}
					Semua permohonan baru sudah ditangani. Anda dapat melihat {approvedItems.length} pesanan disetujui pada tab <strong>Disetujui</strong> atau langsung di kalender.
				{:else}
					Permohonan reservasi pelanggan dari WhatsApp maupun Telegram akan otomatis masuk ke daftar ini untuk Anda tinjau.
				{/if}
			</p>
		</div>
	{:else}
		<!-- Inquiries Grid (Paginated 6 per page) -->
		<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
			{#each pagedInquiries as item (item.id)}
				{@const past = isPastSlot(item)}
				<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 space-y-4 flex flex-col justify-between">
					<div class="space-y-3">
						<!-- Title & Status Badge -->
						<div class="flex items-start justify-between gap-2">
							<h3 class="text-sm sm:text-base font-semibold text-[#1F2421] leading-snug">
								{item.customerName} - {item.orderSummary}
							</h3>
							{#if canDeleteFromQueue(item)}
								<button
									type="button"
									onclick={() => handleActionClick(item.id, 'hapus')}
									title="Hapus dari daftar antrean (agenda kalender tetap tersimpan)"
									aria-label="Hapus dari daftar antrean"
									class="p-1.5 rounded-lg text-[#8A918C] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
								>
									<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
										<polyline points="3 6 5 6 21 6" />
										<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
									</svg>
								</button>
							{/if}
						</div>

						<div class="flex flex-wrap items-center gap-1.5">
							{#if item.status === 'pending' && item.hasCollision}
								<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
									<span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
									Perlu tinjau · bentrok
								</span>
							{:else if item.status === 'pending'}
								<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
									<span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
									Waktu tersedia
								</span>
							{/if}
							{#if past}
								<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-600 border border-gray-200">
									Tanggal sudah lewat
								</span>
							{/if}
						</div>

						<!-- Timing & Channel Note -->
						<div class="space-y-1 font-mono text-xs">
							<div class="font-semibold text-[#1F2421]">
								{item.slotDate} · {item.slotTime}
							</div>
							<div class="text-[#6B726D] font-inter">
								<span class="capitalize">{item.channel}</span> · diterima {item.receivedAt}.
							</div>
						</div>
					</div>

					<!-- Action Buttons -->
					<div class="pt-3 border-t border-[#F3F3EE] flex flex-wrap items-center gap-2">
						{#if item.status === 'approved'}
							<span class="inline-flex items-center gap-1.5 text-xs font-medium text-[#16A34A] py-1">
								<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
									<polyline points="20 6 9 17 4 12" />
								</svg>
								<span>Pesanan disetujui</span>
							</span>
						{:else if item.status === 'rejected' || item.status === 'cancelled'}
							<span class="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 py-1">
								<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
									<line x1="18" y1="6" x2="6" y2="18" />
									<line x1="6" y1="6" x2="18" y2="18" />
								</svg>
								<span>Pesanan ditolak / dibatalkan</span>
							</span>
						{:else if item.status === 'negotiating'}
							<span class="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 py-1">
								<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
									<circle cx="12" cy="12" r="10" />
									<polyline points="12 6 12 12 16 14" />
								</svg>
								<span>Menunggu konfirmasi pembeli</span>
							</span>
							<button
								type="button"
								onclick={() => handleActionClick(item.id, 'usul_waktu')}
								class="ml-auto px-2.5 py-1 text-[11px] font-medium rounded-lg border border-[#D1D5DB] bg-white text-[#1F2421] hover:bg-gray-50 transition-colors cursor-pointer"
							>
								Kirim ulang usulan
							</button>
						{:else if item.hasCollision}
							<button
								type="button"
								onclick={() => handleActionClick(item.id, 'usul_waktu')}
								class="px-3.5 py-2 text-xs font-medium text-white bg-[#22C55E] hover:bg-[#16A34A] rounded-lg transition-colors cursor-pointer"
							>
								Usulkan waktu lain
							</button>
							<button
								type="button"
								onclick={() => handleActionClick(item.id, 'setujui_ubah')}
								class="px-3.5 py-2 text-xs font-medium rounded-lg border border-[#D1D5DB] bg-white text-[#1F2421] hover:bg-gray-50 transition-colors cursor-pointer"
							>
								Setujui setelah ubah
							</button>
							<button
								type="button"
								onclick={() => handleActionClick(item.id, 'tolak')}
								class="px-3.5 py-2 text-xs font-medium rounded-lg border border-[#D1D5DB] bg-white text-[#1F2421] hover:bg-gray-50 transition-colors cursor-pointer"
							>
								Tolak
							</button>
						{:else}
							<button
								type="button"
								onclick={() => handleActionClick(item.id, 'setujui')}
								class="px-4 py-2 text-xs font-medium text-white bg-[#22C55E] hover:bg-[#16A34A] rounded-lg transition-colors cursor-pointer"
							>
								Setujui
							</button>
							<button
								type="button"
								onclick={() => handleActionClick(item.id, 'tolak')}
								class="px-4 py-2 text-xs font-medium rounded-lg border border-[#D1D5DB] bg-white text-[#1F2421] hover:bg-gray-50 transition-colors cursor-pointer"
							>
								Tolak
							</button>
						{/if}
					</div>
				</div>
			{/each}
		</div>

		<!-- Pagination Footer -->
		{#if totalPages > 1}
			<div class="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-[#6B726D]">
				<span>
					Menampilkan {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filteredInquiries.length)} dari {filteredInquiries.length} permohonan
				</span>
				<div class="flex items-center gap-1.5">
					<button
						type="button"
						disabled={safePage <= 1}
						onclick={() => (currentPage = Math.max(1, safePage - 1))}
						class="px-3 py-1.5 rounded-lg border border-[#E5E5DF] bg-white text-[#1F2421] hover:bg-[#FAF9F6] disabled:opacity-40 cursor-pointer"
					>
						Sebelumnya
					</button>
					<span class="px-2 font-mono text-[11px] text-[#374151]">
						{safePage} / {totalPages}
					</span>
					<button
						type="button"
						disabled={safePage >= totalPages}
						onclick={() => (currentPage = Math.min(totalPages, safePage + 1))}
						class="px-3 py-1.5 rounded-lg border border-[#E5E5DF] bg-white text-[#1F2421] hover:bg-[#FAF9F6] disabled:opacity-40 cursor-pointer"
					>
						Berikutnya
					</button>
				</div>
			</div>
		{/if}
	{/if}
</div>
