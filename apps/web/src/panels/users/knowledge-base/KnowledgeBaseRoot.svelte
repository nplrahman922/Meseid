<script lang="ts">
	import { onMount } from 'svelte';
	import KnowledgeBaseHeader from './components/KnowledgeBaseHeader.svelte';
	import KnowledgeBaseTabs from './components/KnowledgeBaseTabs.svelte';
	import KnowledgeBaseActions from './components/KnowledgeBaseActions.svelte';
	import BusinessEntriesCard from './components/BusinessEntriesCard.svelte';
	import LiveSheetsCard from './components/LiveSheetsCard.svelte';
	import UnansweredQuestionsCard from './components/UnansweredQuestionsCard.svelte';
	import AddEntryModal from './components/AddEntryModal.svelte';
	import LiveSheetWizardModal from './components/LiveSheetWizardModal.svelte';
	import DeleteConfirmModal from './components/DeleteConfirmModal.svelte';
	import ImportCsvModal from './components/ImportCsvModal.svelte';
	import { subscribeDomains } from '../../../lib/realtime/refresh-store';
	import {
		fetchLiveSheets,
		syncLiveSheetSource,
		updateLiveSheetSource,
		deleteLiveSheetSource
	} from './knowledge-base-sheets-api.service';
	import {
		fetchKnowledgeBaseList,
		createKnowledgeBaseEntry,
		updateKnowledgeBaseEntry,
		deleteKnowledgeBaseEntry,
		batchImportKnowledgeBase,
		fetchUnansweredQuestions,
		resolveUnansweredQuestion,
		uploadKnowledgeBaseMedia,
		deleteKnowledgeBaseMedia
	} from './knowledge-base-api.service';
	import type {
		KnowledgeBaseEntry,
		KnowledgeBaseTab,
		KbSheetQuota,
		KbSheetSource,
		NewEntryPayload,
		PendingMediaUpload,
		UnansweredQuestion,
		CsvKnowledgeBaseItem
	} from './knowledge-base.types';

	interface Props {
		businessName?: string;
		role?: string;
		dateText?: string;
	}

	let {
		businessName = 'Meseid Store',
		role = 'Owner',
		dateText = ''
	}: Props = $props();

	let activeSubTab = $state<KnowledgeBaseTab>('entries');
	let entries = $state<KnowledgeBaseEntry[]>([]);
	let liveSheets = $state<KbSheetSource[]>([]);
	let sheetQuota = $state<KbSheetQuota>({ used: 0, limit: 2, tier: 'free' });
	let syncingSheetIds = $state<string[]>([]);
	let questions = $state<UnansweredQuestion[]>([]);
	let isLoading = $state(true);
	let toastMessage = $state<string | null>(null);
	let errorMessage = $state<string | null>(null);

	// Modal States
	let isAddModalOpen = $state(false);
	let isSheetWizardOpen = $state(false);
	let editingSheet = $state<KbSheetSource | null>(null);
	let deletingSheet = $state<KbSheetSource | null>(null);
	let modalInitialTitle = $state('');
	let modalInitialCategory = $state('Produk / Harga');
	let modalInitialContent = $state('');
	let modalInitialInternal = $state(false);
	let editingEntry = $state<KnowledgeBaseEntry | null>(null);
	let pendingQuestionId = $state<string | null>(null);

	let isDeleteModalOpen = $state(false);
	let deletingEntry = $state<KnowledgeBaseEntry | null>(null);

	let isImportModalOpen = $state(false);

	function showToast(msg: string) {
		toastMessage = msg;
		setTimeout(() => {
			if (toastMessage === msg) toastMessage = null;
		}, 3500);
	}

	async function loadAllData(options?: { silent?: boolean }) {
		if (!options?.silent) isLoading = true;
		errorMessage = null;
		try {
			const [kbList, questionList, sheetRes] = await Promise.all([
				fetchKnowledgeBaseList(),
				fetchUnansweredQuestions(false),
				fetchLiveSheets().catch(() => ({ items: [], quota: { used: 0, limit: 2, tier: 'free' as const } }))
			]);
			entries = kbList;
			questions = questionList;
			liveSheets = sheetRes.items;
			sheetQuota = sheetRes.quota;
		} catch (err: any) {
			if (!options?.silent) {
				errorMessage = err.message || 'Gagal memuat data Knowledge Base. Silakan coba lagi.';
			}
		} finally {
			if (!options?.silent) isLoading = false;
		}
	}

	onMount(() => {
		loadAllData();
		return subscribeDomains(['kb'], () => loadAllData({ silent: true }));
	});

	function openAddModal() {
		editingEntry = null;
		pendingQuestionId = null;
		modalInitialTitle = '';
		modalInitialCategory = 'Produk / Harga';
		modalInitialContent = '';
		modalInitialInternal = false;
		isAddModalOpen = true;
	}

	function handleEditEntry(entry: KnowledgeBaseEntry) {
		editingEntry = entry;
		pendingQuestionId = null;
		modalInitialTitle = entry.title;
		modalInitialCategory = entry.category;
		modalInitialContent = entry.content;
		modalInitialInternal = entry.is_internal ?? false;
		isAddModalOpen = true;
	}

	function handleCreateFromQuestion(q: UnansweredQuestion) {
		editingEntry = null;
		pendingQuestionId = q.id;
		modalInitialTitle = q.question_text || q.questionText || '';
		modalInitialCategory = 'FAQ';
		modalInitialContent = '';
		modalInitialInternal = false;
		isAddModalOpen = true;
	}

	function handleDeleteRequest(entry: KnowledgeBaseEntry) {
		deletingSheet = null;
		deletingEntry = entry;
		isDeleteModalOpen = true;
	}

	function handleDeleteSheetRequest(sheet: KbSheetSource) {
		deletingEntry = null;
		deletingSheet = sheet;
		isDeleteModalOpen = true;
	}

	async function handleConfirmDelete() {
		if (deletingSheet) {
			try {
				await deleteLiveSheetSource(deletingSheet.id);
				liveSheets = liveSheets.filter((s) => s.id !== deletingSheet!.id);
				sheetQuota = { ...sheetQuota, used: Math.max(0, liveSheets.length) };
				showToast('Tautan Live Spreadsheet berhasil dihapus.');
			} catch (err: any) {
				errorMessage = err.message || 'Gagal menghapus tautan Live Spreadsheet.';
			} finally {
				deletingSheet = null;
			}
			return;
		}
		if (!deletingEntry) return;
		try {
			await deleteKnowledgeBaseEntry(deletingEntry.id);
			entries = entries.filter((e) => e.id !== deletingEntry!.id);
			showToast('Entri berhasil dihapus dari Knowledge Base.');
		} catch (err: any) {
			errorMessage = err.message || 'Gagal menghapus entri.';
		} finally {
			deletingEntry = null;
		}
	}

	function openConnectSheetModal() {
		editingSheet = null;
		isSheetWizardOpen = true;
	}

	function handleEditSheet(sheet: KbSheetSource) {
		editingSheet = sheet;
		isSheetWizardOpen = true;
	}

	function handleSheetSaved(saved: KbSheetSource, isEdit: boolean) {
		if (isEdit) {
			liveSheets = liveSheets.map((s) => (s.id === saved.id ? saved : s));
			showToast('Pengaturan Live Spreadsheet berhasil diperbarui.');
		} else {
			liveSheets = [saved, ...liveSheets];
			sheetQuota = { ...sheetQuota, used: liveSheets.length };
			activeSubTab = 'sheets';
			showToast('Live Spreadsheet berhasil ditautkan dan disinkronkan.');
		}
	}

	async function handleSyncSheet(sheet: KbSheetSource) {
		syncingSheetIds = [...syncingSheetIds, sheet.id];
		try {
			const res = await syncLiveSheetSource(sheet.id);
			liveSheets = liveSheets.map((s) => (s.id === res.item.id ? res.item : s));
			showToast(res.synced ? 'Data Spreadsheet berhasil diperbarui.' : res.errorMessage || 'Sinkronisasi gagal.');
		} catch (err: any) {
			errorMessage = err.message || 'Gagal menyinkronkan Spreadsheet.';
		} finally {
			syncingSheetIds = syncingSheetIds.filter((id) => id !== sheet.id);
		}
	}

	async function handleToggleSheetActive(sheet: KbSheetSource) {
		try {
			const updated = await updateLiveSheetSource(sheet.id, { isActive: !sheet.is_active });
			liveSheets = liveSheets.map((s) => (s.id === updated.id ? updated : s));
			showToast(updated.is_active ? 'Live Spreadsheet diaktifkan untuk AI.' : 'Live Spreadsheet dinonaktifkan.');
		} catch (err: any) {
			errorMessage = err.message || 'Gagal mengubah status Live Spreadsheet.';
		}
	}

	async function handleDeleteExistingMedia(kbId: string, mediaId: string) {
		await deleteKnowledgeBaseMedia(kbId, mediaId);
		entries = entries.map((e) =>
			e.id === kbId ? { ...e, media: (e.media || []).filter((m) => m.id !== mediaId) } : e
		);
		if (editingEntry?.id === kbId) {
			editingEntry = {
				...editingEntry,
				media: (editingEntry.media || []).filter((m) => m.id !== mediaId)
			};
		}
		showToast('Foto lampiran berhasil dihapus.');
	}

	async function handleSaveEntry(payload: NewEntryPayload, pendingMedia: PendingMediaUpload[] = []) {
		let savedEntry: KnowledgeBaseEntry;
		if (editingEntry) {
			const updated = await updateKnowledgeBaseEntry(editingEntry.id, payload);
			savedEntry = { ...updated, media: editingEntry.media || updated.media || [] };
			entries = entries.map((e) => (e.id === savedEntry.id ? savedEntry : e));
			showToast('Entri berhasil diperbarui.');
		} else {
			const created = await createKnowledgeBaseEntry(payload);
			savedEntry = { ...created, media: [] };
			entries = [savedEntry, ...entries];
			showToast('Entri baru berhasil ditambahkan.');

			if (pendingQuestionId) {
				try {
					await resolveUnansweredQuestion(pendingQuestionId, created.id);
					questions = questions.filter((q) => q.id !== pendingQuestionId);
				} catch (err) {
					console.warn('Gagal menandai pertanyaan selesai:', err);
				}
				pendingQuestionId = null;
			}
		}

		if (pendingMedia.length > 0) {
			const uploadedMedia = [...(savedEntry.media || [])];
			for (const item of pendingMedia) {
				const added = await uploadKnowledgeBaseMedia(savedEntry.id, item.file, item.altDescription);
				uploadedMedia.push(added);
			}
			entries = entries.map((e) =>
				e.id === savedEntry.id ? { ...e, media: uploadedMedia } : e
			);
			showToast('Entri & foto lampiran berhasil disimpan.');
		}
		isAddModalOpen = false;
	}

	async function handleImportCsvBatch(items: CsvKnowledgeBaseItem[]) {
		const imported = await batchImportKnowledgeBase(items);
		entries = [...imported, ...entries];
		showToast(`Berhasil mengimpor ${imported.length} entri ke Knowledge Base.`);
	}
</script>

<div class="w-full max-w-5xl mx-auto space-y-6 pb-12">
	<!-- Toast Notification -->
	{#if toastMessage}
		<div class="fixed top-6 right-6 z-50 flex items-center gap-2 px-4 py-2.5 bg-[#1D5E37] text-white text-xs font-inter rounded-xl shadow-lg transition-all animate-bounce">
			<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<polyline points="20 6 9 17 4 12" />
			</svg>
			<span>{toastMessage}</span>
		</div>
	{/if}

	<!-- Header -->
	<KnowledgeBaseHeader {businessName} {role} {dateText} />

	<!-- Error Alert -->
	{#if errorMessage}
		<div class="p-4 bg-red-50 border border-red-200 text-red-600 rounded-2xl text-xs font-inter flex items-center justify-between">
			<span>{errorMessage}</span>
			<button type="button" onclick={() => loadAllData()} class="underline font-medium hover:text-red-800">
				Coba lagi
			</button>
		</div>
	{/if}

	<!-- Tabs -->
	<KnowledgeBaseTabs
		{activeSubTab}
		entriesCount={entries.length}
		sheetsCount={liveSheets.length}
		unansweredCount={questions.length}
		onSelectTab={(tab) => (activeSubTab = tab)}
	/>

	<!-- Action Buttons -->
	<KnowledgeBaseActions
		onAddEntry={openAddModal}
		onImportCsv={() => (isImportModalOpen = true)}
		onConnectSheet={openConnectSheetModal}
	/>

	<!-- Cards Display -->
	{#if activeSubTab === 'entries'}
		<BusinessEntriesCard
			{entries}
			{isLoading}
			onEditEntry={handleEditEntry}
			onDeleteEntry={handleDeleteRequest}
		/>
		<UnansweredQuestionsCard
			{questions}
			{isLoading}
			onCreateEntry={handleCreateFromQuestion}
		/>
	{:else if activeSubTab === 'sheets'}
		<LiveSheetsCard
			sheets={liveSheets}
			quota={sheetQuota}
			{isLoading}
			syncingIds={syncingSheetIds}
			onConnectSheet={openConnectSheetModal}
			onEditSheet={handleEditSheet}
			onSyncSheet={handleSyncSheet}
			onToggleActive={handleToggleSheetActive}
			onDeleteSheet={handleDeleteSheetRequest}
		/>
	{:else}
		<UnansweredQuestionsCard
			{questions}
			{isLoading}
			onCreateEntry={handleCreateFromQuestion}
		/>
	{/if}

	<AddEntryModal
		isOpen={isAddModalOpen}
		editingKbId={editingEntry?.id || null}
		initialTitle={modalInitialTitle}
		initialCategory={modalInitialCategory}
		initialContent={modalInitialContent}
		initialIsInternal={modalInitialInternal}
		initialSendAsSeparateBubble={editingEntry?.send_as_separate_bubble ?? false}
		initialVisibilityScope={editingEntry?.visibility_scope ?? 'root'}
		initialSubPersonaIds={editingEntry?.sub_persona_ids ?? []}
		initialMedia={editingEntry?.media || []}
		onSave={handleSaveEntry}
		onDeleteExistingMedia={handleDeleteExistingMedia}
		onClose={() => (isAddModalOpen = false)}
	/>

	<!-- Delete Confirm Modal -->
	<DeleteConfirmModal
		isOpen={isDeleteModalOpen}
		entryTitle={deletingSheet ? `${deletingSheet.title} (File Google Drive tetap aman)` : deletingEntry?.title || ''}
		onConfirm={handleConfirmDelete}
		onClose={() => (isDeleteModalOpen = false)}
	/>

	<!-- Live Spreadsheet Wizard Modal -->
	<LiveSheetWizardModal
		isOpen={isSheetWizardOpen}
		{editingSheet}
		onSaved={handleSheetSaved}
		onClose={() => (isSheetWizardOpen = false)}
	/>

	<!-- Import CSV Modal -->
	<ImportCsvModal
		isOpen={isImportModalOpen}
		onImport={handleImportCsvBatch}
		onClose={() => (isImportModalOpen = false)}
	/>
</div>
