<script lang="ts">
	import { onMount } from 'svelte';
	import { authState } from '../../../auth/authStore';
	import { subscribeDomains } from '../../../lib/realtime/refresh-store';
	import DokumenHeader from './components/DokumenHeader.svelte';
	import BuatLaporanCard from './components/BuatLaporanCard.svelte';
	import GeneralDocStudioCard from './components/GeneralDocStudioCard.svelte';
	import SemuaFileTableCard from './components/SemuaFileTableCard.svelte';
	import UnduhTerbaruGrid from './components/UnduhTerbaruGrid.svelte';
	import DriveSyncBanner from './components/DriveSyncBanner.svelte';
	import {
		bindWorkspace,
		fetchDocuments,
		fetchWorkspaceStatus,
		getDocumentDownloadUrl,
		initWorkspace,
		resyncWorkspace,
	} from './dokumen-api.service';
	import type {
		BackendDocumentRecord,
		DocumentKind,
		RecentDownloadItem,
		WorkspaceStatusPayload,
	} from './dokumen.types';

	interface Props {
		businessName?: string;
		role?: string;
		dateText?: string;
	}

	let {
		businessName = 'Bisnis Saya',
		role = 'Owner',
		dateText = ''
	}: Props = $props();

	let studioTab = $state<'laporan' | 'bisnis'>('laporan');
	let toastMessage = $state('');
	let loadingDocs = $state(true);
	let loadingWorkspace = $state(true);
	let busyWorkspace = $state(false);
	let driveNotice = $state('');
	let driveNoticeType = $state<'success' | 'error'>('success');
	let selectedKind = $state<DocumentKind | ''>('');
	let records = $state<BackendDocumentRecord[]>([]);
	let workspaceStatus = $state<WorkspaceStatusPayload | null>(null);
	let isPro = $derived(
		workspaceStatus?.isPro ??
			($authState.subscription?.plan_name?.toLowerCase() === 'pro' &&
				$authState.subscription?.status === 'active')
	);

	function showToast(msg: string) {
		toastMessage = msg;
		setTimeout(() => {
			if (toastMessage === msg) toastMessage = '';
		}, 3500);
	}

	async function refreshAll(options?: { silent?: boolean }) {
		if (!options?.silent) {
			loadingDocs = true;
			loadingWorkspace = true;
		}
		try {
			const [docsRes, wsRes] = await Promise.allSettled([
				fetchDocuments(selectedKind ? { kind: selectedKind } : {}),
				fetchWorkspaceStatus(),
			]);
			if (docsRes.status === 'fulfilled') {
				records = docsRes.value;
			} else if (!options?.silent) {
				showToast(docsRes.reason?.message || 'Gagal memuat daftar dokumen.');
			}
			if (wsRes.status === 'fulfilled') {
				workspaceStatus = wsRes.value;
			} else if (!options?.silent) {
				driveNoticeType = 'error';
				driveNotice = wsRes.reason?.message || 'Gagal memuat status Google Drive.';
			}
		} finally {
			if (!options?.silent) {
				loadingDocs = false;
				loadingWorkspace = false;
			}
		}
	}

	let recentItems = $derived<RecentDownloadItem[]>(
		records.slice(0, 3).map((d) => {
			const latest = d.versions?.[0];
			const ext = d.mime.includes('spreadsheet') ? 'excel' : d.mime.includes('wordprocessing') ? 'word' : 'pdf';
			return {
				id: d.id,
				documentId: d.id,
				versionNo: d.latest_version_no,
				fileName: latest?.file_name || d.title,
				fileSize: latest?.byte_size ? `${Math.max(1, Math.round(latest.byte_size / 1024))} KB` : '-',
				updatedAt: new Date(d.updated_at).toLocaleDateString('id-ID'),
				version: `v${d.latest_version_no}`,
				format: ext,
				downloadUrl: getDocumentDownloadUrl(d.id, d.latest_version_no),
			};
		})
	);

	async function handleInitWorkspace() {
		busyWorkspace = true;
		driveNotice = '';
		try {
			await initWorkspace();
			driveNoticeType = 'success';
			driveNotice = `Folder Meseid / ${workspaceStatus?.businessName || businessName} beserta 4 Spreadsheet pembukuan siap digunakan.`;
			await refreshAll();
		} catch (e: any) {
			driveNoticeType = 'error';
			driveNotice = e?.message || 'Gagal menyiapkan folder Google Drive. Silakan coba lagi.';
		} finally {
			busyWorkspace = false;
		}
	}

	async function handleBindWorkspace(payload: any) {
		busyWorkspace = true;
		driveNotice = '';
		try {
			await bindWorkspace(payload);
			driveNoticeType = 'success';
			driveNotice = 'Folder dan file Google Drive berhasil ditautkan.';
			await refreshAll();
		} catch (e: any) {
			driveNoticeType = 'error';
			driveNotice = e?.message || 'Gagal menautkan folder Google Drive.';
			throw e;
		} finally {
			busyWorkspace = false;
		}
	}

	async function handleResync(payload: { scope: 'verify' | 'tab' | 'full'; tabTitle?: string } = { scope: 'verify' }) {
		busyWorkspace = true;
		driveNotice = '';
		try {
			const res = await resyncWorkspace(payload);
			if (res?.issues?.length && res?.bindingStatus !== 'connected') {
				driveNoticeType = 'error';
				driveNotice = `Ditemukan kendala pada Spreadsheet: ${res.issues.slice(0, 2).join(' | ')}. Gunakan tombol "Pulihkan Data" untuk menyusun ulang tab atau file.`;
			} else if (payload.scope === 'tab' && payload.tabTitle) {
				driveNoticeType = 'success';
				driveNotice = `Tab ${payload.tabTitle} berhasil dipulihkan & disusun ulang dari data Meseid${res?.backupTabTitle ? ` (arsip lama: ${res.backupTabTitle})` : ''}.`;
			} else if (payload.scope === 'full') {
				driveNoticeType = 'success';
				driveNotice = 'Seluruh 4 Spreadsheet (01–04) berhasil dibuat ulang dan diisi kembali dari data Meseid.';
			} else {
				driveNoticeType = 'success';
				driveNotice = 'Verifikasi & sinkronisasi Google Drive selesai (semua tab sehat).';
			}
			await refreshAll();
		} catch (e: any) {
			driveNoticeType = 'error';
			driveNotice = e?.message || 'Sinkronisasi Google Drive belum berhasil.';
			throw e;
		} finally {
			busyWorkspace = false;
		}
	}

	onMount(() => {
		refreshAll();
		return subscribeDomains(['dokumen', 'keuangan'], () => refreshAll({ silent: true }));
	});
</script>

<div class="max-w-5xl mx-auto space-y-7 pb-14">
	<DokumenHeader {businessName} {role} {dateText} />

	{#if !loadingWorkspace && !isPro}
		<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm">
			<div class="space-y-0.5">
				<div class="font-semibold">Fitur Dokumen Bisnis &amp; Ekspor Laporan Khusus Paket Pro</div>
				<p class="text-xs text-amber-800">
					Penyiapan 4 Spreadsheet Google Drive, ekspor PDF/Excel resmi, dan pembuatan Invoice/Penawaran/Kwitansi hanya aktif di Paket Pro. Arsip lama Anda tetap dapat diunduh di bawah.
				</p>
			</div>
			<a
				href="/dashboard?tab=langganan"
				class="shrink-0 px-4 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold text-center transition-colors"
			>
				Upgrade ke Pro
			</a>
		</div>
	{/if}

	<!-- 1. Kontrol Google Drive & Tautan Langsung Folder/Spreadsheet (konsisten seperti Google Calendar di Jadwal) -->
	<DriveSyncBanner
		{businessName}
		{workspaceStatus}
		{isPro}
		loadingStatus={loadingWorkspace}
		busy={busyWorkspace}
		notice={driveNotice}
		noticeType={driveNoticeType}
		onInitWorkspace={handleInitWorkspace}
		onBindWorkspace={handleBindWorkspace}
		onResync={handleResync}
	/>

	<!-- 2. Studio Pembuatan Dokumen (2 Mode Rapi) -->
	<div class="space-y-3">
		<div class="flex flex-wrap items-center gap-2 border-b border-[#E5E7EB] pb-2.5 text-xs sm:text-sm font-intel">
			<button
				type="button"
				onclick={() => (studioTab = 'laporan')}
				class="px-3.5 py-1.5 rounded-xl transition-colors cursor-pointer {studioTab === 'laporan'
					? 'bg-[#E8F9E6] text-[#0E6B2B] font-semibold'
					: 'text-[#6B7280] hover:text-[#111111] hover:bg-gray-50'}"
			>
				Ekspor Laporan Keuangan
			</button>
			<button
				type="button"
				onclick={() => (studioTab = 'bisnis')}
				class="px-3.5 py-1.5 rounded-xl transition-colors cursor-pointer {studioTab === 'bisnis'
					? 'bg-[#E8F9E6] text-[#0E6B2B] font-semibold'
					: 'text-[#6B7280] hover:text-[#111111] hover:bg-gray-50'}"
			>
				Buat Dokumen Bisnis (Invoice / Penawaran / Kwitansi)
			</button>
		</div>

		{#if studioTab === 'laporan'}
			<BuatLaporanCard
				{isPro}
				onExportSuccess={async (msg) => {
					showToast(msg);
					await refreshAll();
				}}
			/>
		{:else}
			<GeneralDocStudioCard
				{isPro}
				onCreated={async (msg) => {
					showToast(msg);
					await refreshAll();
				}}
			/>
		{/if}
	</div>

	<!-- 3. Tabel Arsip Dokumen & Riwayat Versi -->
	<SemuaFileTableCard
		{isPro}
		{records}
		loading={loadingDocs}
		{selectedKind}
		onChangeKind={async (k) => {
			selectedKind = k;
			await refreshAll();
		}}
		onMutated={async (msg) => {
			showToast(msg);
			await refreshAll();
		}}
	/>

	{#if recentItems.length > 0}
		<UnduhTerbaruGrid
			items={recentItems}
			onDownload={(item) => {
				if (item.downloadUrl) window.open(item.downloadUrl, '_blank');
				showToast(`Mengunduh ${item.fileName}`);
			}}
		/>
	{/if}

	{#if toastMessage}
		<div class="fixed bottom-6 right-6 z-50 bg-[#111111] text-white text-xs px-4 py-2.5 rounded-xl shadow-lg border border-gray-700">
			{toastMessage}
		</div>
	{/if}
</div>
