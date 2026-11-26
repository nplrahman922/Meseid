<script lang="ts">
	import type { WorkspaceStatusPayload } from '../dokumen.types';
	import DriveBindModal from './DriveBindModal.svelte';
	import DriveRecoveryModal from './DriveRecoveryModal.svelte';

	interface Props {
		businessName?: string;
		workspaceStatus?: WorkspaceStatusPayload | null;
		isPro?: boolean;
		loadingStatus?: boolean;
		busy?: boolean;
		notice?: string;
		noticeType?: 'success' | 'error';
		onInitWorkspace?: () => Promise<void> | void;
		onBindWorkspace?: (payload: any) => Promise<void>;
		onResync?: (payload?: { scope: 'verify' | 'tab' | 'full'; tabTitle?: string }) => Promise<void> | void;
	}

	let {
		businessName = 'Bisnis Saya',
		workspaceStatus = null,
		isPro = true,
		loadingStatus = false,
		busy = false,
		notice = '',
		noticeType = 'success',
		onInitWorkspace,
		onBindWorkspace,
		onResync,
	}: Props = $props();

	let bindModalOpen = $state(false);
	let recoveryModalOpen = $state(false);
	let displayBiz = $derived(workspaceStatus?.businessName || businessName);
	let b = $derived(workspaceStatus?.binding || null);
	let isWorkspaceReady = $derived(Boolean(workspaceStatus?.hasDriveScope && b?.binding_status === 'connected'));
	let hasAnyBinding = $derived(Boolean(workspaceStatus?.hasDriveScope && b && (b.drive_root_folder_id || b.sheet_01_id)));

	let driveLinks = $derived([
		b?.drive_root_folder_id
			? { kind: 'folder' as const, label: `Folder Meseid / ${displayBiz}`, url: `https://drive.google.com/drive/folders/${b.drive_root_folder_id}` }
			: null,
		b?.sheet_01_id
			? { kind: 'sheet' as const, label: '01 Kas & Jurnal', url: `https://docs.google.com/spreadsheets/d/${b.sheet_01_id}/edit` }
			: null,
		b?.sheet_02_id
			? { kind: 'sheet' as const, label: '02 Utang & Aset', url: `https://docs.google.com/spreadsheets/d/${b.sheet_02_id}/edit` }
			: null,
		b?.sheet_03_id
			? { kind: 'sheet' as const, label: '03 Laporan Keuangan', url: `https://docs.google.com/spreadsheets/d/${b.sheet_03_id}/edit` }
			: null,
		b?.sheet_04_id
			? { kind: 'sheet' as const, label: '04 Helper SPT', url: `https://docs.google.com/spreadsheets/d/${b.sheet_04_id}/edit` }
			: null,
		b?.export_folder_id
			? { kind: 'archive' as const, label: '05 Arsip PDF/XLSX', url: `https://drive.google.com/drive/folders/${b.export_folder_id}` }
			: null,
	].filter((x): x is { kind: 'folder' | 'sheet' | 'archive'; label: string; url: string } => x !== null));
</script>

<div class="bg-white rounded-2xl border border-[#E5E7EB] p-5 sm:p-6 shadow-xs space-y-4">
	<div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
		<div class="flex items-start md:items-center gap-3.5">
			<div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 {isWorkspaceReady ? 'bg-emerald-50 text-emerald-600 border border-emerald-200' : 'bg-gray-100 text-gray-500 border border-gray-200'}">
				<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
					<polyline points="14 2 14 8 20 8"></polyline>
					<line x1="16" y1="13" x2="8" y2="13"></line>
					<line x1="16" y1="17" x2="8" y2="17"></line>
				</svg>
			</div>

			<div class="space-y-1">
				<div class="flex flex-wrap items-center gap-2">
					<h3 class="text-sm font-semibold text-[#111111]">Google Drive &amp; Spreadsheet Pembukuan</h3>
					{#if isWorkspaceReady}
						<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#E8F9E6] text-[#0E6B2B] border border-[#C6F0C2]">
							<span class="w-1.5 h-1.5 rounded-full bg-[#1ED10E]"></span>
							Terhubung &amp; Sinkron
						</span>
					{:else if b?.binding_status === 'schema_corrupted'}
						<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
							Struktur Tab Perlu Dipulihkan
						</span>
					{:else if b?.binding_status === 'missing_or_trashed'}
						<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-red-50 text-red-700 border border-red-200">
							File Drive Hilang / Di Trash
						</span>
					{:else if workspaceStatus?.hasDriveScope}
						<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
							Siap Diinisialisasi
						</span>
					{:else}
						<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-600 border border-gray-200">
							Izin Drive Belum Aktif
						</span>
					{/if}
				</div>

				<p class="text-xs text-[#6B7280] leading-relaxed">
					{#if loadingStatus && !workspaceStatus}
						Memuat status koneksi Google Drive...
					{:else if !workspaceStatus}
						Status koneksi Google Drive belum tersedia. Hubungkan Google di menu <strong>Kanal</strong> atau muat ulang halaman.
					{:else if !workspaceStatus.hasDriveScope}
						File dokumen tetap tersimpan aman di Meseid. Aktifkan izin Google Drive agar 4 Spreadsheet Pembukuan dan Arsip otomatis tersimpan ke <strong>Drive Saya / Meseid / {displayBiz}</strong>.
					{:else if isWorkspaceReady}
						{workspaceStatus.accountEmail || 'Akun Google'} · Lokasi: <strong>Drive Saya / Meseid / {displayBiz}</strong>
						{#if b?.last_synced_at}
							· Sinkron terakhir {new Date(b.last_synced_at).toLocaleString('id-ID')}
						{/if}
					{:else}
						Akun Google siap ({workspaceStatus.accountEmail || 'Terhubung'}) · Klik <strong>Inisialisasi Folder Drive</strong> untuk membuat folder <strong>Drive Saya / Meseid / {displayBiz}</strong> beserta 4 spreadsheet pembukuan otomatis.
					{/if}
				</p>
			</div>
		</div>

		<div class="flex flex-wrap items-center gap-2 shrink-0">
			{#if !isPro}
				<span class="px-3.5 py-2 text-xs font-medium rounded-xl bg-gray-100 text-gray-600 border border-gray-200">
					Khusus Paket Pro
				</span>
			{:else if workspaceStatus && !workspaceStatus.hasDriveScope}
				<a
					href="/api/auth/google?features=calendar,drive&returnUrl=/dashboard?tab=dokumen"
					class="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white transition-colors"
				>
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
						<polyline points="15 3 21 3 21 9" />
						<line x1="10" y1="14" x2="21" y2="3" />
					</svg>
					<span>Aktifkan Google Drive</span>
				</a>
			{:else if hasAnyBinding}
				<button
					type="button"
					disabled={busy}
					onclick={() => Promise.resolve(onResync?.({ scope: 'verify' })).catch(() => {})}
					class="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl border border-[#D1D5DB] bg-white text-[#111111] hover:bg-gray-50 transition-colors cursor-pointer disabled:opacity-50"
				>
					<svg class="w-3.5 h-3.5 shrink-0 {busy ? 'animate-spin text-[#0E6B2B]' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M21 12a9 9 0 1 1-2.64-6.36" />
						<polyline points="21 3 21 9 15 9" />
					</svg>
					<span>{busy ? 'Menyinkronkan...' : 'Sinkronkan Drive'}</span>
				</button>
				<button
					type="button"
					disabled={busy}
					onclick={() => (recoveryModalOpen = true)}
					class="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl border border-[#C6F0C2] bg-[#F0FDF4] text-[#0E6B2B] hover:bg-[#DCFCE7] transition-colors cursor-pointer disabled:opacity-50"
				>
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<polyline points="1 4 1 10 7 10" />
						<path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
					</svg>
					<span>Pulihkan dari DB</span>
				</button>
				<button
					type="button"
					disabled={busy}
					onclick={() => (bindModalOpen = true)}
					class="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl border border-[#D1D5DB] bg-white text-[#4B5563] hover:bg-gray-50 cursor-pointer"
				>
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
						<path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
					</svg>
					<span>Ubah Tautan</span>
				</button>
			{:else if workspaceStatus?.hasDriveScope}
				<button
					type="button"
					disabled={busy}
					onclick={() => onInitWorkspace?.()}
					class="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white transition-colors cursor-pointer disabled:opacity-50"
				>
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
						<line x1="12" y1="11" x2="12" y2="17" />
						<line x1="9" y1="14" x2="15" y2="14" />
					</svg>
					<span>{busy ? 'Menyiapkan...' : 'Inisialisasi Folder Drive'}</span>
				</button>
				<button
					type="button"
					disabled={busy}
					onclick={() => (bindModalOpen = true)}
					class="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl bg-white border border-[#D1D5DB] text-[#111111] hover:bg-gray-50 cursor-pointer"
				>
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
						<path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
					</svg>
					<span>Tautkan Manual</span>
				</button>
			{/if}
		</div>
	</div>

	{#if notice}
		<div class="p-3 rounded-xl border text-xs leading-relaxed {noticeType === 'error' ? 'bg-red-50 border-red-200 text-red-700' : 'bg-[#F0FDF4] border-[#DCFCE7] text-[#166534]'}">
			{notice}
		</div>
	{/if}

	{#if driveLinks.length > 0}
		<div class="pt-3 border-t border-[#F3F4F6] space-y-2">
			<div class="text-[11px] font-medium text-[#6B7280]">
				Akses Cepat Lokasi File &amp; Spreadsheet Anda:
			</div>
			<div class="flex flex-wrap gap-2">
				{#each driveLinks as link}
					<a
						href={link.url}
						target="_blank"
						rel="noopener noreferrer"
						class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#C6F0C2] hover:bg-[#F0FDF4] text-xs font-medium text-[#0E6B2B] transition-colors"
					>
						{#if link.kind === 'folder'}
							<svg class="w-3.5 h-3.5 shrink-0 text-[#0E6B2B]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
								<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
							</svg>
						{:else if link.kind === 'archive'}
							<svg class="w-3.5 h-3.5 shrink-0 text-[#0E6B2B]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
								<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
								<polyline points="14 2 14 8 20 8" />
							</svg>
						{:else}
							<svg class="w-3.5 h-3.5 shrink-0 text-[#0E6B2B]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
								<rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
								<line x1="3" y1="9" x2="21" y2="9" />
								<line x1="3" y1="15" x2="21" y2="15" />
								<line x1="9" y1="9" x2="9" y2="21" />
							</svg>
						{/if}
						<span>{link.label}</span>
						<svg class="w-3 h-3 shrink-0 text-[#0E6B2B]/70" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<line x1="7" y1="17" x2="17" y2="7" />
							<polyline points="7 7 17 7 17 17" />
						</svg>
					</a>
				{/each}
			</div>
		</div>
	{/if}
</div>

<DriveBindModal
	open={bindModalOpen}
	binding={b}
	saving={busy}
	onClose={() => (bindModalOpen = false)}
	onSubmit={async (payload) => {
		if (onBindWorkspace) await onBindWorkspace(payload);
	}}
/>

<DriveRecoveryModal
	open={recoveryModalOpen}
	{busy}
	onClose={() => (recoveryModalOpen = false)}
	onRecoverTab={async (tabTitle) => {
		await onResync?.({ scope: 'tab', tabTitle });
	}}
	onRebuildFull={async () => {
		await onResync?.({ scope: 'full' });
	}}
/>
