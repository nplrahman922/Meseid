<script lang="ts">
	import type { AccessRuleItem } from '../kanal.types';

	interface Props {
		item: AccessRuleItem;
		isAnalyzing: boolean;
		subPersonas?: Array<{ id: string; name: string; parent_persona: 'assistant' | 'admin' }>;
		onToggleSelect: (id: string) => void;
		onToggleActive: (item: AccessRuleItem) => void;
		onToggleBlock: (item: AccessRuleItem) => void;
		onUpdatePersona: (item: AccessRuleItem, persona: 'assistant' | 'admin') => void;
		onUpdateSubPersona?: (item: AccessRuleItem, subPersonaId: string | null) => void;
		onUpdateTriggerMode: (item: AccessRuleItem, trigger: 'mention_or_reply' | 'always') => void;
		onConfigureWelcome?: (item: AccessRuleItem) => void;
		onRefreshBehavior: (item: AccessRuleItem) => void;
	}

	let {
		item,
		isAnalyzing,
		subPersonas = [],
		onToggleSelect,
		onToggleActive,
		onToggleBlock,
		onUpdatePersona,
		onUpdateSubPersona,
		onUpdateTriggerMode,
		onConfigureWelcome,
		onRefreshBehavior
	}: Props = $props();

	function getCategoryBadgeClass(label: string | null): string {
		if (!label) return 'bg-gray-100 text-gray-600 border-gray-200';
		const l = label.toLowerCase();
		if (l.includes('owner') || l.includes('pemilik')) {
			return 'bg-emerald-50 text-emerald-800 border-emerald-300 font-semibold';
		}
		if (l.includes('pembeli aktif') || l.includes('aktif bertransaksi')) {
			return 'bg-emerald-100/70 text-emerald-900 border-emerald-300';
		}
		if (l.includes('loyal') || l.includes('vip') || l.includes('komunitas')) {
			return 'bg-purple-50 text-purple-800 border-purple-200';
		}
		if (l.includes('calon') || l.includes('tanya')) {
			return 'bg-amber-50 text-amber-800 border-amber-200';
		}
		if (l.includes('ramah') || l.includes('pasar') || l.includes('jual beli')) {
			return 'bg-sky-50 text-sky-800 border-sky-200';
		}
		if (l.includes('operasional') || l.includes('staff') || l.includes('tim')) {
			return 'bg-slate-100 text-slate-800 border-slate-300';
		}
		if (l.includes('manajemen') || l.includes('finansial')) {
			return 'bg-teal-50 text-teal-800 border-teal-300';
		}
		if (l.includes('proyek') || l.includes('event') || l.includes('kritis') || l.includes('komplain')) {
			return 'bg-orange-50 text-orange-800 border-orange-200';
		}
		if (l.includes('kasar') || l.includes('toksik') || l.includes('spam')) {
			return 'bg-red-50 text-red-800 border-red-200';
		}
		return 'bg-gray-100 text-gray-700 border-gray-200';
	}
</script>

<tr class="hover:bg-[#FAF9F6] transition-colors font-inter">
	<!-- Status & Checkbox -->
	<td class="py-3 px-4 align-top">
		<div class="flex items-center gap-2">
			<input
				type="checkbox"
				checked={item.isSelected}
				onchange={() => onToggleSelect(item.id)}
				class="w-4 h-4 rounded text-[#1D5E37] border-[#D1D5DB] focus:ring-[#1D5E37] cursor-pointer"
			/>
			{#if item.status === 'active'}
				<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-[#EAEFE9] text-[#1D5E37] border border-[#D1E0D3]">
					<svg class="w-3 h-3 text-[#1D5E37] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
					Aktif
				</span>
			{:else if item.status === 'blocked'}
				<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-red-50 text-red-700 border border-red-200">
					<svg class="w-3 h-3 text-red-600 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>
					Diblokir
				</span>
			{:else}
				<span class="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-normal bg-gray-100 text-gray-600">
					Nonaktif
				</span>
			{/if}
		</div>
	</td>

	<!-- Name, Custom Label & Nemotron Behavior Summary -->
	<td class="py-3 px-4 align-top max-w-xs">
		<div class="flex items-center gap-2 flex-wrap mb-1">
			<span class="font-medium text-[#1F2421]">{item.target_name}</span>
			{#if item.custom_label}
				<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium border {getCategoryBadgeClass(item.custom_label)}">
					{item.custom_label}
				</span>
			{/if}
		</div>
		<!-- Behavioral Profiling -->
		<div class="p-2 rounded-lg bg-gray-50/80 border border-gray-100 text-[11px] text-gray-700">
			<div class="flex items-start justify-between gap-1">
				<p class="leading-relaxed">
					{item.behavior_summary || 'Belum ada ringkasan karakter kontak.'}
				</p>
				<button
					type="button"
					title="Perbarui Ringkasan Kontak"
					disabled={isAnalyzing}
					onclick={() => onRefreshBehavior(item)}
					class="p-1 text-gray-400 hover:text-[#1D5E37] rounded cursor-pointer disabled:opacity-50 shrink-0"
				>
					<svg class="w-3.5 h-3.5 {isAnalyzing ? 'animate-spin text-[#1D5E37]' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>
				</button>
			</div>
		</div>
	</td>

	<!-- Channel, Type & Role Persona Selector -->
	<td class="py-3 px-4 align-top">
		<div class="space-y-1.5">
			<div class="flex items-center gap-1.5">
				<span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium {item.channel === 'whatsapp' ? 'bg-emerald-50 text-emerald-800' : 'bg-sky-50 text-sky-800'}">
					{item.channel === 'whatsapp' ? 'WhatsApp' : 'Telegram'}
				</span>
				<span class="text-[10px] text-gray-500">
					{item.target_type === 'group' ? 'Grup' : 'Nomor'}
				</span>
			</div>

			<div class="flex items-center gap-1">
				<select
					value={item.persona_mode || 'admin'}
					disabled={item.is_owner}
					onchange={(e) => onUpdatePersona(item, (e.target as HTMLSelectElement).value as any)}
					class="text-[11px] py-1 px-2 rounded-md border font-medium focus:outline-none transition-colors {item.is_owner ? 'cursor-not-allowed opacity-90' : 'cursor-pointer'} {item.persona_mode === 'assistant' ? 'border-[#D1E0D3] bg-[#EAEFE9]/60 text-[#1D5E37] focus:border-[#1D5E37]' : 'border-gray-200 bg-white text-gray-700 focus:border-gray-400'}"
					title={item.is_owner ? 'Peran akun pemilik toko dilindungi dan selalu berperan sebagai Asisten Bisnis' : 'Pilih peran AI untuk target ini'}
				>
					<option value="assistant">
						{item.target_type === 'group' ? 'Asisten Bisnis (Tim Internal)' : 'Asisten Bisnis (Owner/Tim)'}
					</option>
					<option value="admin">
						{item.target_type === 'group' ? 'Admin Toko (Pelanggan/Publik)' : 'Admin Toko (Pelanggan/Tamu)'}
					</option>
				</select>
			</div>

			{#if subPersonas.length > 0 && onUpdateSubPersona}
				{@const eligibleSubs = subPersonas.filter((sp) => (item.is_owner ? sp.parent_persona === 'assistant' : sp.parent_persona === (item.persona_mode || 'admin')))}
				{#if eligibleSubs.length > 0}
					<div class="flex items-center gap-1">
						<select
							value={item.sub_persona_id || ''}
							onchange={(e) => onUpdateSubPersona(item, (e.currentTarget as HTMLSelectElement).value || null)}
							class="text-[11px] py-1 px-2 rounded-md border border-[#D1E0D3] bg-[#FAF9F6] text-[#1F2421] font-medium focus:outline-none focus:border-[#1D5E37] cursor-pointer"
							title="Pilih cabang sub-persona (Pohon Faktor)"
						>
							<option value="">Cabang: Langsung Induk</option>
							{#each eligibleSubs as sp (sp.id)}
								<option value={sp.id}>Cabang: {sp.name}</option>
							{/each}
						</select>
					</div>
				{/if}
			{/if}

			{#if item.target_type === 'group'}
				<div class="flex items-center gap-1">
					<select
						value={item.trigger_mode || 'mention_or_reply'}
						onchange={(e) => onUpdateTriggerMode(item, (e.target as HTMLSelectElement).value as any)}
						class="text-[11px] py-1 px-2 rounded-md border border-gray-200 bg-white text-gray-700 font-medium focus:outline-none focus:border-[#1D5E37] cursor-pointer"
						title="Pilih cara pemicu respons bot di dalam grup"
					>
						<option value="mention_or_reply">Pemicu: @Mention / Balas Bot</option>
						<option value="always">Pemicu: Respons Semua Pesan</option>
					</select>
				</div>
				{#if onConfigureWelcome}
					<button
						type="button"
						onclick={() => onConfigureWelcome(item)}
						title="Atur pesan sapaan otomatis untuk anggota baru di grup ini"
						class="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[10.5px] font-medium border transition-colors cursor-pointer {item.welcome_enabled
							? 'bg-[#EAEFE9] text-[#1D5E37] border-[#D1E0D3] hover:bg-[#DCE7DC]'
							: 'bg-white text-[#525A55] border-[#DCDCD5] hover:bg-[#FAF9F6]'}"
					>
						<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
							<circle cx="8.5" cy="7" r="4" />
							<line x1="20" y1="8" x2="20" y2="14" />
							<line x1="23" y1="11" x2="17" y2="11" />
						</svg>
						<span>{item.welcome_enabled ? (item.welcome_ai_enhance ? 'Sapaan: Aktif (AI)' : 'Sapaan: Aktif') : 'Atur Sapaan'}</span>
					</button>
				{/if}
			{/if}
		</div>
	</td>

	<!-- Target ID (Phone number or Group ID) -->
	<td class="py-3 px-4 align-top font-mono text-[11px] text-gray-800">
		<div class="flex items-center gap-1.5 flex-wrap">
			<span>{item.target_id}</span>
			{#if item.is_owner}
				<span class="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
					Owner
				</span>
			{/if}
		</div>
	</td>

	<!-- Action Buttons -->
	<td class="py-3 px-4 align-top text-right">
		{#if item.is_owner}
			<span
				class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-not-allowed select-none"
				title="Nomor kontak utama pemilik toko dilindungi dari pemblokiran"
			>
				<svg class="w-3.5 h-3.5 text-emerald-600 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
					<path d="M7 11V7a5 5 0 0 1 10 0v4"/>
				</svg>
				<span>Terlindungi</span>
			</span>
		{:else}
			<div class="inline-flex items-center justify-end gap-1.5 flex-wrap">
				{#if item.status !== 'blocked'}
					<button
						type="button"
						onclick={() => onToggleActive(item)}
						class="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer transition-colors {item.status === 'active' ? 'bg-gray-100 text-gray-700 border border-gray-200 hover:bg-gray-200' : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'}"
					>
						<span>{item.status === 'active' ? 'Nonaktifkan' : '✓ Aktifkan'}</span>
					</button>
				{/if}

				<button
					type="button"
					onclick={() => onToggleBlock(item)}
					class="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer transition-colors {item.status === 'blocked' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100' : 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'}"
				>
					{#if item.status === 'blocked'}
						<span>✓ Buka Blokir</span>
					{:else}
						<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>
						<span>Blokir</span>
					{/if}
				</button>
			</div>
		{/if}
	</td>
</tr>
