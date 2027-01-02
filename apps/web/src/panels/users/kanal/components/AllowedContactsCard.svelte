<script lang="ts">
	import { onMount } from 'svelte';
	import type { AccessRuleItem } from '../kanal.types';
	import { syncOwnerWhatsappGroups } from '../kanal-bot.service';
	import AccessRulesFilterBar from './AccessRulesFilterBar.svelte';
	import AccessRulesTableRow from './AccessRulesTableRow.svelte';
	import GroupWelcomeConfigModal from './GroupWelcomeConfigModal.svelte';
	import { listSubPersonas } from '../../persona-bot/tree/sub-persona-api.service';
	import type { SubPersonaItem } from '../../persona-bot/tree/sub-persona.types';

	interface Props {
		isOpenForAll?: boolean;
		refreshTrigger?: number;
		onRuleStatusChanged?: () => void;
	}

	let {
		isOpenForAll: propIsOpenForAll,
		refreshTrigger = 0,
		onRuleStatusChanged
	}: Props = $props();

	let isOpenForAll = $state(true);
	$effect(() => {
		if (propIsOpenForAll !== undefined) {
			isOpenForAll = propIsOpenForAll;
		}
	});
	let rules = $state<AccessRuleItem[]>([]);
	let subPersonas = $state<SubPersonaItem[]>([]);
	let activeChannel = $state<'all' | 'whatsapp' | 'telegram'>('all');
	let activeCategory = $state<'all' | 'group' | 'number' | 'blocked'>('all');
	let searchQuery = $state('');
	let analyzingTargetId = $state<string | null>(null);
	let assistantAccessNotice = $state<string | null>(null);
	let isSyncingGroups = $state(false);
	let groupSyncNotice = $state<{ type: 'success' | 'info' | 'error'; message: string } | null>(null);
	let welcomeModalRule = $state<AccessRuleItem | null>(null);

	let hasSharedAssistantAccess = $derived(
		rules.some((r) => !r.is_owner && r.persona_mode === 'assistant' && r.status !== 'blocked')
	);

	let filteredRules = $derived(
		rules.filter((item) => {
			if (activeChannel !== 'all' && item.channel !== activeChannel) return false;
			if (activeCategory === 'group' && item.target_type !== 'group') return false;
			if (activeCategory === 'number' && item.target_type !== 'number') return false;
			if (activeCategory === 'blocked' && item.status !== 'blocked') return false;
			if (searchQuery.trim()) {
				const q = searchQuery.toLowerCase();
				return (
					item.target_name.toLowerCase().includes(q) ||
					(item.custom_label && item.custom_label.toLowerCase().includes(q)) ||
					item.target_id.toLowerCase().includes(q)
				);
			}
			return true;
		})
	);

	async function loadRulesFromApi() {
		try {
			const res = await fetch('/api/owner/kanal/access-rules', {
				headers: { Accept: 'application/json' },
				credentials: 'include'
			});
			if (res.ok) {
				const json = await res.json();
				const data = json.data;
				if (data) {
					isOpenForAll = data.global_access_mode === 'open';
					if (Array.isArray(data.rules)) {
						rules = data.rules.map((r: any) => ({ ...r, isSelected: false }));
					}
				}
			}
		} catch {
			// Fallback
		}
	}

	async function syncWhatsAppGroups(options?: { silent?: boolean }) {
		if (isSyncingGroups) return;
		isSyncingGroups = true;
		if (!options?.silent) groupSyncNotice = null;
		try {
			const res = await syncOwnerWhatsappGroups();
			if (!options?.silent) {
				groupSyncNotice = {
					type: !res.success ? 'error' : res.connected ? 'success' : 'info',
					message: res.message
				};
			}
		} finally {
			isSyncingGroups = false;
			await loadRulesFromApi();
		}
	}

	async function refreshRulesWithSync() {
		await syncWhatsAppGroups({ silent: true });
	}

	async function toggleGlobalAccess() {
		const newMode = isOpenForAll ? 'whitelist' : 'open';
		isOpenForAll = !isOpenForAll;
		try {
			await fetch('/api/owner/kanal/global-access', {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
				credentials: 'include',
				body: JSON.stringify({ mode: newMode })
			});
		} catch {
			isOpenForAll = !isOpenForAll;
		}
	}

	async function updateRulePatch(
		item: AccessRuleItem,
		patch: Partial<Pick<AccessRuleItem, 'status' | 'persona_mode' | 'trigger_mode'>>
	) {
		const prev = {
			status: item.status,
			persona_mode: item.persona_mode,
			trigger_mode: item.trigger_mode
		};
		Object.assign(item, patch);
		try {
			const res = await fetch('/api/owner/kanal/access-rules', {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
				credentials: 'include',
				body: JSON.stringify({
					channel: item.channel,
					target_type: item.target_type,
					target_id: item.target_id,
					...patch
				})
			});
			if (!res.ok) {
				Object.assign(item, prev);
			} else if (patch.status !== undefined) {
				onRuleStatusChanged?.();
			}
		} catch {
			Object.assign(item, prev);
		}
	}

	async function toggleActiveStatus(item: AccessRuleItem) {
		if (item.is_owner) return;
		const newStatus = item.status === 'active' ? 'disabled' : 'active';
		await updateRulePatch(item, { status: newStatus });
	}

	async function toggleBlockStatus(item: AccessRuleItem) {
		if (item.is_owner) return;
		const newStatus = item.status === 'blocked' ? 'active' : 'blocked';
		await updateRulePatch(item, { status: newStatus });
	}

	async function updateGroupPersona(item: AccessRuleItem, newPersona: 'assistant' | 'admin') {
		await updateRulePatch(item, { persona_mode: newPersona });
		if (newPersona === 'assistant' && !item.is_owner) {
			assistantAccessNotice =
				item.target_type === 'group'
					? `Grup "${item.target_name}" kini aktif sebagai Asisten Bisnis. Seluruh anggota di dalam grup ini dapat mengakses jadwal dan pencatatan keuangan (khusus paket Pro). Pastikan hanya tim internal terpercaya yang berada di dalamnya.`
					: `Kontak "${item.target_name}" kini aktif sebagai Asisten Bisnis dan dapat mengakses jadwal serta pencatatan keuangan (khusus paket Pro).`;
		} else if (assistantAccessNotice) {
			assistantAccessNotice = null;
		}
	}

	async function updateTriggerMode(item: AccessRuleItem, newTrigger: 'mention_or_reply' | 'always') {
		await updateRulePatch(item, { trigger_mode: newTrigger });
	}
	async function updateSubPersona(item: AccessRuleItem, subPersonaId: string | null) {
		await updateRulePatch(item, { sub_persona_id: subPersonaId } as any);
	}

	async function refreshBehavior(item: AccessRuleItem) {
		analyzingTargetId = item.target_id;
		try {
			const res = await fetch('/api/owner/kanal/analyze-behavior', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
				credentials: 'include',
				body: JSON.stringify({
					channel: item.channel,
					target_id: item.target_id,
					target_type: item.target_type
				})
			});
			if (res.ok) {
				const json = await res.json();
				const result = json.data || json;
				if (result?.behavior_summary) {
					item.behavior_summary = result.behavior_summary;
					item.behavior_analyzed_at = result.behavior_analyzed_at;
				}
			}
		} catch {
			// Error
		} finally {
			analyzingTargetId = null;
		}
	}

	function toggleSelect(id: string) {
		rules = rules.map((r) => (r.id === id ? { ...r, isSelected: !r.isSelected } : r));
	}

	let lastHandledRefreshTrigger = 0;
	$effect(() => {
		const nextTrigger = refreshTrigger;
		if (nextTrigger > 0 && nextTrigger !== lastHandledRefreshTrigger) {
			lastHandledRefreshTrigger = nextTrigger;
			loadRulesFromApi();
		}
	});

	onMount(() => {
		loadRulesFromApi();
		listSubPersonas().then((items) => (subPersonas = items)).catch(() => {});
	});
</script>

<div class="bg-[#FAF9F6] rounded-2xl border border-[#E5E5DF] p-5 sm:p-6 space-y-6 shadow-xs font-inter">
	<!-- Header -->
	<div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
		<div>
			<h2 class="text-base sm:text-lg font-medium text-[#1F2421]">
				Hak Akses Grup &amp; Daftar Nomor
			</h2>
			<p class="text-xs text-[#6B726D] mt-0.5">
				Kelola izin interaksi bot, pemblokiran spam, dan peran Asisten vs Admin Toko di WhatsApp &amp; Telegram.
			</p>
		</div>
		<div class="flex flex-wrap items-center gap-2 self-start sm:self-auto">
			<button
				type="button"
				disabled={isSyncingGroups}
				onclick={() => syncWhatsAppGroups()}
				class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D1E0D3] bg-[#EAEFE9]/60 text-xs font-medium text-[#1D5E37] hover:bg-[#EAEFE9] cursor-pointer transition-colors disabled:opacity-50"
			>
				<svg class="w-3.5 h-3.5 {isSyncingGroups ? 'animate-spin' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
					<circle cx="9" cy="7" r="4" />
					<path d="M23 21v-2a4 4 0 0 0-3-3.87" />
					<path d="M16 3.13a4 4 0 0 1 0 7.75" />
				</svg>
				<span>{isSyncingGroups ? 'Menyinkronkan...' : 'Sinkronkan Grup WA'}</span>
			</button>
			<button
				type="button"
				disabled={isSyncingGroups}
				onclick={refreshRulesWithSync}
				class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs text-gray-700 hover:bg-gray-50 cursor-pointer transition-colors disabled:opacity-50"
			>
				<svg class="w-3.5 h-3.5 text-gray-500 {isSyncingGroups ? 'animate-spin' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>
				<span>Perbarui Data</span>
			</button>
		</div>
	</div>

	{#if groupSyncNotice}
		<div
			class="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-xs {groupSyncNotice.type === 'success'
				? 'bg-[#EAEFE9]/70 border-[#D1E0D3] text-[#1D5E37]'
				: groupSyncNotice.type === 'error'
					? 'bg-red-50 border-red-200 text-red-700'
					: 'bg-gray-50 border-gray-200 text-gray-700'}"
		>
			<span>{groupSyncNotice.message}</span>
			<button
				type="button"
				onclick={() => (groupSyncNotice = null)}
				aria-label="Tutup pemberitahuan sinkronisasi"
				title="Tutup"
				class="p-1 rounded hover:bg-black/5 cursor-pointer shrink-0"
			>
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
			</button>
		</div>
	{/if}

	<!-- Global Access Mode Toggle Box -->
	<div class="flex items-center gap-3 p-3 bg-gray-50/70 rounded-xl border border-gray-200">
		<button
			type="button"
			aria-label="Toggle Terbuka Untuk Semua Nomor"
			onclick={toggleGlobalAccess}
			class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ease-in-out {isOpenForAll ? 'bg-[#1D5E37]' : 'bg-[#D1D5DB]'}"
		>
			<span
				class="pointer-events-none inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out mt-[3px] {isOpenForAll ? 'translate-x-4.5 ml-0' : 'translate-x-1'}"
			></span>
		</button>
		<div>
			<div class="text-xs sm:text-sm font-medium text-[#1F2421]">
				Terbuka Untuk Semua Nomor &amp; Pengguna
			</div>
			<div class="text-[11px] {isOpenForAll ? 'text-[#1D5E37]' : 'text-[#6B726D]'}">
				{isOpenForAll ? 'Aktif (Tamu umum dapat chat toko, kecuali yang diblokir)' : 'Nonaktif (Hanya nomor aktif yang dilayani)'}
			</div>
		</div>
	</div>

	<!-- Assistant Mode Access Security Notice -->
	{#if hasSharedAssistantAccess || assistantAccessNotice}
		<div class="flex items-start gap-3 p-3.5 rounded-xl border border-amber-200 bg-amber-50/80 text-amber-950">
			<svg class="w-4 h-4 text-amber-700 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
			</svg>
			<div class="text-[11px] leading-relaxed flex-1">
				<p class="font-medium text-amber-900">Perhatian Keamanan Akses Asisten Bisnis</p>
				<p class="text-amber-800 mt-0.5">
					{assistantAccessNotice ||
						'Kontak atau grup dengan peran Asisten Bisnis memberikan akses penuh jadwal dan pencatatan keuangan (khusus akun Pro) kepada semua anggota di dalamnya. Pastikan hanya pemilik, partner usaha, atau tim internal terpercaya yang tergabung.'}
				</p>
			</div>
			{#if assistantAccessNotice}
				<button type="button" onclick={() => (assistantAccessNotice = null)} aria-label="Tutup pemberitahuan" title="Tutup pemberitahuan" class="p-1 rounded-md text-amber-700 hover:bg-amber-100 cursor-pointer shrink-0 transition-colors">
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
				</button>
			{/if}
		</div>
	{/if}

	<!-- Filter Bar Subcomponent -->
	<AccessRulesFilterBar
		{activeChannel}
		{activeCategory}
		bind:searchQuery
		onSelectChannel={(c) => (activeChannel = c)}
		onSelectCategory={(cat) => (activeCategory = cat)}
	/>

	<!-- Table -->
	<div class="rounded-xl border border-[#E5E5DF] overflow-hidden bg-white">
		<div class="px-4 py-2.5 border-b border-[#E5E5DF] flex items-center justify-between bg-[#FAF9F6] text-xs">
			<span class="font-medium text-[#1F2421]">
				Daftar Nomor &amp; Grup Terdaftar
			</span>
			<span class="text-[#6B726D]">
				{filteredRules.length} data ditemukan
			</span>
		</div>

		<div class="overflow-x-auto">
			<table class="w-full text-left text-xs">
				<thead class="text-[#6B726D] border-b border-[#E5E5DF] bg-white">
					<tr>
						<th class="py-2.5 px-4 font-normal">Status</th>
						<th class="py-2.5 px-4 font-normal">Nama &amp; Catatan Kontak</th>
						<th class="py-2.5 px-4 font-normal">Kanal &amp; Peran</th>
						<th class="py-2.5 px-4 font-normal">Nomor / Target</th>
						<th class="py-2.5 px-4 font-normal text-right">Aksi</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-[#F3F3EE]">
					{#each filteredRules as item (item.id)}
						<AccessRulesTableRow
							{item}
							{subPersonas}
							isAnalyzing={analyzingTargetId === item.target_id}
							onToggleSelect={toggleSelect}
							onToggleActive={toggleActiveStatus}
							onToggleBlock={toggleBlockStatus}
							onUpdatePersona={updateGroupPersona}
							onUpdateSubPersona={updateSubPersona}
							onUpdateTriggerMode={updateTriggerMode}
							onConfigureWelcome={(target) => (welcomeModalRule = target)}
							onRefreshBehavior={refreshBehavior}
						/>
					{/each}
				</tbody>
			</table>
		</div>

		<!-- Table Footer -->
		<div class="px-4 py-3 border-t border-[#E5E5DF] bg-[#FAF9F6] flex items-center justify-between text-xs text-[#6B726D]">
			<span>{filteredRules.length} data ditampilkan</span>
			<span>Pengaturan tersimpan otomatis.</span>
		</div>
	</div>
</div>

<GroupWelcomeConfigModal
	rule={welcomeModalRule}
	onClose={() => (welcomeModalRule = null)}
	onSaved={(updated) => {
		rules = rules.map((r) => (r.id === updated.id ? { ...r, ...updated } : r));
		onRuleStatusChanged?.();
	}}
/>
