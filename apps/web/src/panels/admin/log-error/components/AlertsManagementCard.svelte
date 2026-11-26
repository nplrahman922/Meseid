<script lang="ts">
	import type {
		AdminAlertItem,
		AdminAlertSeverity,
		AdminAlertsResponse,
		AdminAlertStatus
	} from '../log-error.types';

	interface Props {
		data: AdminAlertsResponse | null;
		loading: boolean;
		statusFilter: string;
		severityFilter: string;
		onFilterChange: (status: string, severity: string) => void;
		onCreateAlert: (payload: {
			severity: AdminAlertSeverity;
			title: string;
			description: string;
		}) => Promise<void>;
		onUpdateStatus: (id: string, nextStatus: AdminAlertStatus) => Promise<void>;
	}

	let {
		data,
		loading,
		statusFilter,
		severityFilter,
		onFilterChange,
		onCreateAlert,
		onUpdateStatus
	}: Props = $props();

	let showCreateForm = $state(false);
	let newSeverity = $state<AdminAlertSeverity>('high');
	let newTitle = $state('');
	let newDescription = $state('');
	let submitting = $state(false);
	let busyAlertId = $state<string | null>(null);

	function severityBadge(sev: AdminAlertSeverity): string {
		if (sev === 'critical') return 'bg-red-100 text-red-800 border-red-200';
		if (sev === 'high') return 'bg-orange-100 text-orange-800 border-orange-200';
		if (sev === 'medium') return 'bg-amber-100 text-amber-800 border-amber-200';
		return 'bg-slate-100 text-slate-700 border-slate-200';
	}

	function statusBadge(st: AdminAlertStatus): string {
		if (st === 'open') return 'bg-red-50 text-red-700 border-red-200';
		if (st === 'acknowledged') return 'bg-amber-50 text-amber-800 border-amber-200';
		return 'bg-[#E9F9EA] text-[#0E6B2B] border-[#C6F0C2]';
	}

	function formatTime(iso: string): string {
		try {
			return new Date(iso).toLocaleString('id-ID', {
				day: '2-digit',
				month: 'short',
				hour: '2-digit',
				minute: '2-digit'
			});
		} catch {
			return iso;
		}
	}

	async function handleCreateSubmit(e: Event) {
		e.preventDefault();
		if (!newTitle.trim() || !newDescription.trim()) return;
		submitting = true;
		try {
			await onCreateAlert({
				severity: newSeverity,
				title: newTitle.trim(),
				description: newDescription.trim()
			});
			newTitle = '';
			newDescription = '';
			showCreateForm = false;
		} finally {
			submitting = false;
		}
	}

	async function handleAction(item: AdminAlertItem, nextStatus: AdminAlertStatus) {
		busyAlertId = item.id;
		try {
			await onUpdateStatus(item.id, nextStatus);
		} finally {
			busyAlertId = null;
		}
	}
</script>

<section class="bg-white rounded-2xl border border-[#E5E7EB] shadow-2xs overflow-hidden font-inter">
	<div class="px-5 py-4 border-b border-[#F3F4F6] flex flex-wrap items-center justify-between gap-3">
		<div>
			<h2 class="text-sm font-intel font-semibold text-[#111111]">Alert &amp; Insiden Operasional</h2>
			<p class="text-xs text-[#6B7280] mt-0.5">
				Alert otomatis dari error kritis pipeline maupun catatan manual insiden Admin.
			</p>
		</div>
		<div class="flex flex-wrap items-center gap-2">
			<select
				aria-label="Filter status alert"
				value={statusFilter}
				onchange={(e) => onFilterChange((e.target as HTMLSelectElement).value, severityFilter)}
				class="text-xs font-inter px-3 py-1.5 rounded-xl border border-[#E5E7EB] bg-white text-[#111827] focus:outline-none focus:border-[#0E6B2B]"
			>
				<option value="all">Semua Status</option>
				<option value="open">Open</option>
				<option value="acknowledged">Acknowledged</option>
				<option value="resolved">Resolved</option>
			</select>
			<select
				aria-label="Filter severity alert"
				value={severityFilter}
				onchange={(e) => onFilterChange(statusFilter, (e.target as HTMLSelectElement).value)}
				class="text-xs font-inter px-3 py-1.5 rounded-xl border border-[#E5E7EB] bg-white text-[#111827] focus:outline-none focus:border-[#0E6B2B]"
			>
				<option value="all">Semua Severity</option>
				<option value="critical">Critical</option>
				<option value="high">High</option>
				<option value="medium">Medium</option>
				<option value="low">Low</option>
			</select>
			<button
				type="button"
				onclick={() => (showCreateForm = !showCreateForm)}
				class="inline-flex items-center gap-1.5 text-xs font-inter font-medium px-3 py-1.5 rounded-xl bg-[#0E6B2B] text-white hover:bg-[#0B5723] transition cursor-pointer"
			>
				{#if showCreateForm}
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
					<span>Tutup Form</span>
				{:else}
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
					<span>Catat Alert</span>
				{/if}
			</button>
		</div>
	</div>

	{#if showCreateForm}
		<form
			onsubmit={handleCreateSubmit}
			class="px-5 py-4 bg-[#F9FAFB] border-b border-[#E5E7EB] grid grid-cols-1 md:grid-cols-12 gap-3"
		>
			<div class="md:col-span-3">
				<label for="alert-sev" class="block text-[11px] font-medium text-[#374151] mb-1">Severity</label>
				<select
					id="alert-sev"
					bind:value={newSeverity}
					class="w-full text-xs font-inter text-[#111827] px-3 py-2 rounded-xl border border-[#D1D5DB] bg-white focus:outline-none focus:border-[#0E6B2B]"
				>
					<option value="low">Low</option>
					<option value="medium">Medium</option>
					<option value="high">High</option>
					<option value="critical">Critical</option>
				</select>
			</div>
			<div class="md:col-span-9">
				<label for="alert-title" class="block text-[11px] font-medium text-[#374151] mb-1">Judul Insiden</label>
				<input
					id="alert-title"
					type="text"
					required
					maxlength="180"
					bind:value={newTitle}
					placeholder="Contoh: Provider Groq rate-limit 429 berulang"
					class="w-full text-xs font-inter text-[#111827] placeholder:text-[#9CA3AF] px-3 py-2 rounded-xl border border-[#D1D5DB] bg-white focus:outline-none focus:border-[#0E6B2B]"
				/>
			</div>
			<div class="md:col-span-10">
				<label for="alert-desc" class="block text-[11px] font-medium text-[#374151] mb-1">Deskripsi &amp; Catatan Tindak Lanjut</label>
				<input
					id="alert-desc"
					type="text"
					required
					maxlength="1000"
					bind:value={newDescription}
					placeholder="Detail teknis tanpa PII / isi chat pelanggan..."
					class="w-full text-xs font-inter text-[#111827] placeholder:text-[#9CA3AF] px-3 py-2 rounded-xl border border-[#D1D5DB] bg-white focus:outline-none focus:border-[#0E6B2B]"
				/>
			</div>
			<div class="md:col-span-2 flex items-end">
				<button
					type="submit"
					disabled={submitting}
					class="w-full inline-flex items-center justify-center gap-1.5 text-xs font-inter font-medium px-3 py-2 rounded-xl bg-[#0E6B2B] text-white hover:bg-[#0B5723] disabled:opacity-50 cursor-pointer"
				>
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
					<span>{submitting ? 'Menyimpan...' : 'Simpan Alert'}</span>
				</button>
			</div>
		</form>
	{/if}

	<div class="p-5">
		{#if loading && !data}
			<p class="text-xs text-[#6B7280] py-6 text-center">Memuat daftar alert...</p>
		{:else if !data || data.items.length === 0}
			<div class="py-8 text-center rounded-xl border border-dashed border-[#D1D5DB] bg-[#FAFAFA]">
				<p class="text-sm font-semibold text-[#0E6B2B]">Tidak ada alert aktif</p>
				<p class="text-xs text-[#6B7280] mt-1">
					Semua komponen operasional berada dalam kondisi normal untuk filter saat ini.
				</p>
			</div>
		{:else}
			<div class="space-y-2.5">
				{#each data.items as item (item.id)}
					<div class="p-3.5 rounded-xl border border-[#E5E7EB] hover:border-[#C6F0C2] transition flex flex-col md:flex-row md:items-center justify-between gap-3">
						<div class="min-w-0">
							<div class="flex flex-wrap items-center gap-2 mb-1">
								<span class="px-2 py-0.5 text-[10px] font-bold uppercase rounded-full border {severityBadge(item.severity)}">
									{item.severity}
								</span>
								<span class="px-2 py-0.5 text-[10px] font-semibold uppercase rounded-full border {statusBadge(item.status)}">
									{item.status}
								</span>
								<span class="text-[11px] text-[#6B7280]">{formatTime(item.createdAt)}</span>
							</div>
							<p class="text-sm font-semibold text-[#111827]">{item.title}</p>
							<p class="text-xs text-[#4B5563] mt-0.5 break-words">{item.description}</p>
						</div>
						<div class="flex items-center gap-2 shrink-0">
							{#if item.status === 'open'}
								<button
									type="button"
									disabled={busyAlertId === item.id}
									onclick={() => handleAction(item, 'acknowledged')}
									class="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
								>
									<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
									<span>Acknowledge</span>
								</button>
							{/if}
							{#if item.status !== 'resolved'}
								<button
									type="button"
									disabled={busyAlertId === item.id}
									onclick={() => handleAction(item, 'resolved')}
									class="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-[#C6F0C2] text-[#0E6B2B] bg-[#E8F9E6] hover:bg-[#D5F4D7] disabled:opacity-50 cursor-pointer"
								>
									<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
									<span>Resolve</span>
								</button>
							{:else}
								<button
									type="button"
									disabled={busyAlertId === item.id}
									onclick={() => handleAction(item, 'open')}
									class="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-[#D1D5DB] text-[#4B5563] hover:bg-[#F3F4F6] disabled:opacity-50 cursor-pointer"
								>
									<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>
									<span>Buka Lagi</span>
								</button>
							{/if}
						</div>
					</div>
				{/each}
			</div>
		{/if}
	</div>
</section>
