<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { subscribeDomains } from '../../../lib/realtime/refresh-store';
	import {
		approveFollowupLead,
		convertFollowupLead,
		dismissFollowupLead,
		fetchFollowupOverview,
		triggerManualFollowupScan,
		updateFollowupConfig
	} from './followup-api.service';
	import type {
		FollowupInterval,
		FollowupLeadStatus,
		ProactiveFollowupConfig,
		ProactiveFollowupLead,
		ProactiveFollowupStats
	} from './followup.types';
	import FollowupKpiCards from './components/FollowupKpiCards.svelte';
	import FollowupLeadCard from './components/FollowupLeadCard.svelte';
	import FollowupSettingsModal from './components/FollowupSettingsModal.svelte';

	type FilterTab = 'pending_approval' | 'scheduled' | 'sent' | 'converted' | 'dismissed' | 'all';

	let loading = $state(true);
	let scanning = $state(false);
	let savingConfig = $state(false);
	let busyLeadId = $state<string | null>(null);
	let settingsOpen = $state(false);
	let activeFilter = $state<FilterTab>('pending_approval');
	let searchQuery = $state('');
	let feedbackText = $state<string | null>(null);
	let errorText = $state<string | null>(null);

	let config = $state<ProactiveFollowupConfig>({
		enabled: false,
		inactivity_hours: 6,
		min_potential_score: 65,
		daily_send_limit: 15,
		notify_channel: 'auto',
		custom_notify_recipient: null,
		respect_operating_hours: true,
		use_kb_context: true,
		custom_lead_criteria: null
	});

	let stats = $state<ProactiveFollowupStats>({
		pendingApproval: 0,
		scheduled: 0,
		sentThisMonth: 0,
		sentToday: 0,
		dailySendLimit: 15,
		convertedCount: 0,
		conversionRatePct: 0
	});

	let leads = $state<ProactiveFollowupLead[]>([]);
	let unsubRealtime: (() => void) | null = null;

	let visibleLeads = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		return leads.filter((lead) => {
			const matchTab =
				activeFilter === 'all'
					? true
					: activeFilter === 'scheduled'
						? lead.status === 'scheduled' || lead.status === 'sending'
						: activeFilter === 'converted'
							? lead.status === 'converted' || lead.status === 'cancelled_replied'
							: lead.status === activeFilter;
			if (!matchTab) return false;
			if (!q) return true;
			return (
				(lead.customerName || '').toLowerCase().includes(q) ||
				lead.shortCode.toLowerCase().includes(q) ||
				lead.aiSummary.toLowerCase().includes(q)
			);
		});
	});

	async function loadOverview(silent = false) {
		if (!silent) loading = true;
		errorText = null;
		try {
			const data = await fetchFollowupOverview({ status: 'all' });
			config = data.config;
			stats = data.stats;
			leads = data.leads;
		} catch (e: any) {
			errorText = e?.message || 'Gagal memuat data Prospek & Follow-Up.';
		} finally {
			loading = false;
		}
	}

	async function handleToggleAutoDetect() {
		savingConfig = true;
		errorText = null;
		feedbackText = null;
		try {
			config = await updateFollowupConfig({ enabled: !config.enabled });
			feedbackText = config.enabled
				? 'Deteksi otomatis prospek diam diaktifkan. Semua pesan tetap menunggu izin Anda sebelum dikirim.'
				: 'Deteksi otomatis prospek dinonaktifkan sementara.';
		} catch (e: any) {
			errorText = e?.message || 'Gagal mengubah status deteksi otomatis.';
		} finally {
			savingConfig = false;
		}
	}

	async function handleSaveSettings(patch: Partial<ProactiveFollowupConfig>) {
		savingConfig = true;
		errorText = null;
		try {
			config = await updateFollowupConfig(patch);
			settingsOpen = false;
			feedbackText = 'Pengaturan anti-spam & notifikasi Owner berhasil disimpan.';
			await loadOverview(true);
		} catch (e: any) {
			errorText = e?.message || 'Gagal menyimpan pengaturan.';
		} finally {
			savingConfig = false;
		}
	}

	async function handleManualScan() {
		scanning = true;
		errorText = null;
		feedbackText = null;
		try {
			const res = await triggerManualFollowupScan();
			feedbackText =
				res.createdCount > 0
					? `Pemindaian selesai: ditemukan ${res.createdCount} prospek potensial baru dari ${res.scannedCandidates} chat yang diperiksa.`
					: `Pemindaian selesai (${res.scannedCandidates} chat diperiksa): belum ada prospek baru yang memenuhi syarat.`;
			await loadOverview(true);
			if (res.createdCount > 0) activeFilter = 'pending_approval';
		} catch (e: any) {
			errorText = e?.message || 'Gagal memindai prospek.';
		} finally {
			scanning = false;
		}
	}

	async function handleApprove(leadId: string, interval: FollowupInterval, draftMessage: string) {
		busyLeadId = leadId;
		errorText = null;
		feedbackText = null;
		try {
			const updated = await approveFollowupLead(leadId, interval, draftMessage);
			feedbackText = `Prospek #${updated.shortCode} disetujui dan masuk antrean terjadwal.`;
			await loadOverview(true);
		} catch (e: any) {
			errorText = e?.message || 'Gagal menjadwalkan follow-up.';
		} finally {
			busyLeadId = null;
		}
	}

	async function handleDismiss(leadId: string) {
		busyLeadId = leadId;
		errorText = null;
		try {
			const updated = await dismissFollowupLead(leadId);
			feedbackText = `Prospek #${updated.shortCode} diabaikan.`;
			await loadOverview(true);
		} catch (e: any) {
			errorText = e?.message || 'Gagal mengabaikan prospek.';
		} finally {
			busyLeadId = null;
		}
	}

	async function handleConvert(leadId: string) {
		busyLeadId = leadId;
		errorText = null;
		try {
			const updated = await convertFollowupLead(leadId);
			feedbackText = `Prospek #${updated.shortCode} ditandai berhasil Deal.`;
			await loadOverview(true);
		} catch (e: any) {
			errorText = e?.message || 'Gagal menandai Deal.';
		} finally {
			busyLeadId = null;
		}
	}

	onMount(() => {
		void loadOverview();
		unsubRealtime = subscribeDomains(['followup', 'beranda'], () => void loadOverview(true));
	});

	onDestroy(() => {
		unsubRealtime?.();
	});
</script>

<section class="w-full max-w-6xl mx-auto space-y-5">
	<!-- Header -->
	<div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
		<div class="space-y-1">
			<h1 class="text-xl sm:text-2xl font-inter font-semibold tracking-tight text-[#1F2421]">
				Prospek &amp; Follow-Up AI
			</h1>
			<p class="text-[13px] font-inter text-[#6B726D] leading-relaxed">
				AI mendeteksi pelanggan potensial yang berhenti di tengah jalan. Semua pesan baru dikirim setelah mendapat izin Anda.
			</p>
		</div>

		<div class="flex flex-wrap items-center gap-2.5 shrink-0">
			<button
				type="button"
				disabled={savingConfig}
				onclick={handleToggleAutoDetect}
				class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-inter font-medium transition-colors cursor-pointer {config.enabled
					? 'bg-[#EEF5F0] border-[#C6DFCD] text-[#1D5E37]'
					: 'bg-white border-[#DCDCD5] text-[#525A55]'}"
			>
				<span class="w-2 h-2 rounded-full {config.enabled ? 'bg-[#1D5E37]' : 'bg-[#9CA3AF]'}"></span>
				<span>Deteksi Otomatis: {config.enabled ? 'Aktif' : 'Nonaktif'}</span>
			</button>

			<button
				type="button"
				onclick={() => (settingsOpen = true)}
				class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#FAF9F6] border border-[#DCDCD5] text-xs font-inter font-medium text-[#3D4440] cursor-pointer"
			>
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
				</svg>
				<span>Pengaturan Anti-Spam</span>
			</button>

			<button
				type="button"
				disabled={scanning}
				onclick={handleManualScan}
				class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D5E37] hover:bg-[#164A2B] disabled:opacity-50 text-white text-xs font-inter font-medium cursor-pointer"
			>
				<svg class="w-3.5 h-3.5 {scanning ? 'animate-spin' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<polyline points="23 4 23 10 17 10" />
					<path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
				</svg>
				<span>{scanning ? 'Memindai...' : 'Pindai Sekarang'}</span>
			</button>
		</div>
	</div>

	{#if feedbackText}
		<div class="rounded-xl bg-[#EEF5F0] border border-[#C6DFCD] px-4 py-2.5 text-xs font-inter text-[#1D5E37]">
			{feedbackText}
		</div>
	{/if}

	{#if errorText}
		<div class="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-2.5 text-xs font-inter text-[#991B1B]">
			{errorText}
		</div>
	{/if}

	<FollowupKpiCards {stats} />

	<!-- Filter Tabs & Search -->
	<div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
		<div class="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F3F3EE] border border-[#E5E5DF]">
			{#each [
				{ id: 'pending_approval', label: `Menunggu Izin (${stats.pendingApproval})` },
				{ id: 'scheduled', label: `Terjadwal (${stats.scheduled})` },
				{ id: 'sent', label: 'Terkirim' },
				{ id: 'converted', label: 'Deal & Selesai' },
				{ id: 'dismissed', label: 'Ditolak' },
				{ id: 'all', label: 'Semua' }
			] as tab}
				<button
					type="button"
					onclick={() => (activeFilter = tab.id as FilterTab)}
					class="px-3 py-1.5 rounded-lg text-xs font-inter transition-colors cursor-pointer {activeFilter === tab.id
						? 'bg-white text-[#1D5E37] font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.04)]'
						: 'text-[#525A55] hover:text-[#1F2421]'}"
				>
					{tab.label}
				</button>
			{/each}
		</div>

		<div class="relative w-full md:w-64">
			<svg class="w-3.5 h-3.5 text-[#8A918C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<circle cx="11" cy="11" r="8" />
				<line x1="21" y1="21" x2="16.65" y2="16.65" />
			</svg>
			<input
				type="text"
				bind:value={searchQuery}
				placeholder="Cari prospek..."
				class="w-full pl-8 pr-3 py-2 rounded-xl bg-white border border-[#E5E5DF] text-xs font-inter text-[#1F2421] placeholder:text-[#8A918C] focus:outline-hidden focus:border-[#1D5E37]"
			/>
		</div>
	</div>

	<!-- Leads List -->
	{#if loading}
		<div class="py-12 text-center text-xs font-inter text-[#6B726D]">Memuat daftar prospek...</div>
	{:else if visibleLeads.length === 0}
		<div class="rounded-2xl bg-white border border-dashed border-[#DCDCD5] py-12 px-6 text-center space-y-2">
			<div class="text-sm font-inter font-medium text-[#3D4440]">
				Belum ada prospek pada filter ini
			</div>
			<p class="text-xs font-inter text-[#78807A] max-w-md mx-auto leading-relaxed">
				Aktifkan <strong>Deteksi Otomatis</strong> atau klik <strong>Pindai Sekarang</strong> agar AI mengevaluasi percakapan pelanggan yang berhenti di tengah jalan.
			</p>
		</div>
	{:else}
		<div class="space-y-3.5">
			{#each visibleLeads as lead (lead.id)}
				<FollowupLeadCard
					{lead}
					busy={busyLeadId === lead.id}
					onApprove={handleApprove}
					onDismiss={handleDismiss}
					onConvert={handleConvert}
				/>
			{/each}
		</div>
	{/if}

	<!-- Anti-Spam Guard Footer Bar -->
	<div class="rounded-xl bg-[#FAF9F6] border border-[#E5E5DF] px-4 py-3 flex items-center gap-2.5 text-xs font-inter text-[#525A55]">
		<svg class="w-4 h-4 text-[#1D5E37] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
		</svg>
		<span>
			<strong>Proteksi Anti-Spam WA Aktif:</strong>
			{config.respect_operating_hours ? 'Pengiriman hanya di Jam Operasional,' : 'Jam operasional fleksibel,'}
			jeda acak 15–45 dtk, maks {config.daily_send_limit} pesan/hari, khusus chat pribadi non-grup.
		</span>
	</div>
</section>

<FollowupSettingsModal
	open={settingsOpen}
	{config}
	saving={savingConfig}
	onClose={() => (settingsOpen = false)}
	onSave={handleSaveSettings}
/>
