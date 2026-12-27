<script lang="ts">
	import type { AdminOwnerListItem } from '../../daftar-owner/daftar-owner.types';
	import type { FreeQuotaPolicyItem, UpsertFreePolicyPayload } from '../kuota-paket.types';
	import { formatIdr, formatUsd } from '../../ringkasan/ringkasan-api.service';

	interface Props {
		policies: FreeQuotaPolicyItem[];
		owners: AdminOwnerListItem[];
		fxRateIdr: number;
		saving?: boolean;
		onSavePolicy: (payload: UpsertFreePolicyPayload) => Promise<void> | void;
	}

	let { policies, owners, fxRateIdr, saving = false, onSavePolicy }: Props = $props();

	let showForm = $state(false);
	let policyCode = $state('default_weekly_free');
	let displayName = $state('Kuota Mingguan Standar Akun Gratis');
	let promoLabel = $state('');
	let scopeType = $state<'global' | 'owner'>('global');
	let ownerId = $state('');
	let dailyCreditUsd = $state(0.01);
	let weeklyCreditUsd = $state(0.035);
	let exhaustedBehavior = $state<'pause_ai' | 'deterministic_only'>('pause_ai');
	let isUnlimited = $state(false);
	let promoStartsAt = $state('');
	let promoEndsAt = $state('');
	let isActive = $state(true);
	let priority = $state(0);
	let notes = $state('');

	function openEdit(p: FreeQuotaPolicyItem) {
		policyCode = p.policy_code;
		displayName = p.display_name;
		promoLabel = p.promo_label || '';
		scopeType = p.scope_type;
		ownerId = p.owner_id || '';
		dailyCreditUsd = Number(p.daily_credit_usd || 0);
		weeklyCreditUsd = Number(p.weekly_credit_usd || 0);
		exhaustedBehavior = p.exhausted_behavior;
		isUnlimited = Boolean(p.is_unlimited);
		promoStartsAt = p.promo_starts_at ? p.promo_starts_at.slice(0, 16) : '';
		promoEndsAt = p.promo_ends_at ? p.promo_ends_at.slice(0, 16) : '';
		isActive = Boolean(p.is_active);
		priority = Number(p.priority || 0);
		notes = p.notes || '';
		showForm = true;
	}

	function openCreatePromo() {
		policyCode = `promo_free_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`;
		displayName = 'Promo Gratis Unlimited';
		promoLabel = 'Promo Spesial';
		scopeType = 'global';
		ownerId = '';
		dailyCreditUsd = 0.05;
		weeklyCreditUsd = 0.25;
		exhaustedBehavior = 'pause_ai';
		isUnlimited = true;
		promoStartsAt = '';
		promoEndsAt = '';
		isActive = true;
		priority = 10;
		notes = 'Promo bebas batas sementara untuk seluruh akun Gratis.';
		showForm = true;
	}

	function behaviorLabel(val: string): string {
		if (val === 'pause_ai') return 'Jeda AI sementara';
		if (val === 'deterministic_only') return 'Balasan standar (tanpa AI)';
		return val;
	}

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		await onSavePolicy({
			policyCode: policyCode.trim(),
			displayName: displayName.trim(),
			promoLabel: promoLabel.trim() || null,
			scopeType,
			ownerId: scopeType === 'owner' ? ownerId : null,
			dailyCreditUsd: Number(dailyCreditUsd),
			weeklyCreditUsd: Number(weeklyCreditUsd),
			exhaustedBehavior,
			isUnlimited,
			promoStartsAt: promoStartsAt ? new Date(promoStartsAt).toISOString() : null,
			promoEndsAt: promoEndsAt ? new Date(promoEndsAt).toISOString() : null,
			isActive,
			priority: Number(priority),
			notes: notes.trim() || null
		});
		showForm = false;
	}
</script>

<section class="rounded-2xl bg-white border border-[#E4E6E2] p-5 shadow-2xs space-y-4">
	<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
		<div>
			<h2 class="text-sm font-inter font-semibold text-[#1F2421]">
				2. Kebijakan Kuota Gratis & Promo Unlimited
			</h2>
			<p class="text-xs font-inter text-[#6B726D] mt-0.5">
				Atur batas subsidi harian/mingguan USD bagi akun Gratis serta jadwal Promo Unlimited (berlaku langsung tanpa restart server).
			</p>
		</div>

		<button
			type="button"
			onclick={openCreatePromo}
			class="inline-flex items-center gap-1.5 self-start sm:self-auto px-3.5 py-2 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-xs font-inter font-medium cursor-pointer shrink-0 transition-colors"
		>
			<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<line x1="12" y1="5" x2="12" y2="19" />
				<line x1="5" y1="12" x2="19" y2="12" />
			</svg>
			<span>Buat Kebijakan / Promo</span>
		</button>
	</div>

	<div class="grid grid-cols-1 {policies.length > 1 ? 'md:grid-cols-2' : ''} gap-3 text-xs font-inter">
		{#each policies as pol (pol.id)}
			<article class="rounded-xl border border-[#E4E6E2] p-4 space-y-3 bg-[#F7F8F6]/60">
				<div class="flex items-start justify-between gap-2">
					<div>
						<div class="font-semibold text-[#1F2421] flex flex-wrap items-center gap-1.5">
							<span>{pol.display_name}</span>
							{#if pol.is_unlimited}
								<span class="px-2 py-0.5 rounded-full text-[10px] bg-[#E9EFEA] text-[#1B4332] border border-[#1B4332]/30">
									Promo Unlimited
								</span>
							{/if}
						</div>
						<div class="text-[11px] text-[#6B726D] mt-0.5">
							<code>{pol.policy_code}</code> · Cakupan: <strong>{pol.scope_type === 'global' ? 'Global' : 'Per Owner'}</strong> · Prioritas {pol.priority}
						</div>
					</div>
					<span
						class="px-2.5 py-0.5 rounded-full text-[10px] font-medium border shrink-0 {pol.is_active
							? 'bg-[#E9EFEA] text-[#1B4332] border-[#1B4332]/30'
							: 'bg-[#F4F5F3] text-[#6B726D] border-[#E4E6E2]'}"
					>
						{pol.is_active ? 'Aktif' : 'Nonaktif'}
					</span>
				</div>

				<div class="relative z-10 grid grid-cols-2 gap-3 text-[11px] bg-white/95 border border-[#E4E6E2] rounded-xl p-3">
					<div>
						<div class="text-[#6B726D]">Batas Harian</div>
						<div class="font-inter font-semibold text-xs text-[#1F2421] mt-0.5">
							{formatUsd(Number(pol.daily_credit_usd), 4)}
							<span class="font-inter font-normal text-[11px] text-[#6B726D]">(≈ {formatIdr(Number(pol.daily_credit_usd) * fxRateIdr)})</span>
						</div>
					</div>
					<div>
						<div class="text-[#6B726D]">Batas Mingguan</div>
						<div class="font-inter font-semibold text-xs text-[#1F2421] mt-0.5">
							{formatUsd(Number(pol.weekly_credit_usd), 4)}
							<span class="font-inter font-normal text-[11px] text-[#6B726D]">(≈ {formatIdr(Number(pol.weekly_credit_usd) * fxRateIdr)})</span>
						</div>
					</div>
				</div>

				<div class="relative z-10 flex items-center justify-between gap-2 pt-1 text-[11px] text-[#4B5563]">
					<span>Saat kuota habis: <strong class="text-[#1F2421]">{behaviorLabel(pol.exhausted_behavior)}</strong></span>
					<button
						type="button"
						onclick={() => openEdit(pol)}
						class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#E4E6E2] text-[#1B4332] font-medium hover:bg-[#E9EFEA] hover:border-[#D5E2D9] cursor-pointer transition-colors"
					>
						<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
							<path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
						</svg>
						<span>Ubah Kebijakan</span>
					</button>
				</div>
			</article>
		{/each}
	</div>

	{#if showForm}
		<form onsubmit={handleSubmit} class="rounded-xl border border-[#D5E2D9] bg-[#F7FDF6] p-4 space-y-3 text-xs font-inter">
			<div class="flex items-center justify-between">
				<h3 class="text-xs font-inter font-semibold text-[#1B4332]">Editor Kebijakan Kuota Gratis</h3>
				<button type="button" onclick={() => (showForm = false)} aria-label="Tutup editor" class="p-1 rounded-lg text-[#6B726D] hover:text-[#1F2421] hover:bg-white/70 cursor-pointer">
					<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<line x1="18" y1="6" x2="6" y2="18" />
						<line x1="6" y1="6" x2="18" y2="18" />
					</svg>
				</button>
			</div>

			<div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
				<div>
					<label for="pol-code" class="block text-[11px] font-medium text-[#374151] mb-1">Kode Kebijakan *</label>
					<input id="pol-code" type="text" bind:value={policyCode} required class="w-full px-3 py-2 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#1B4332]" />
				</div>
				<div>
					<label for="pol-name" class="block text-[11px] font-medium text-[#374151] mb-1">Nama Tampilan *</label>
					<input id="pol-name" type="text" bind:value={displayName} required class="w-full px-3 py-2 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#1B4332]" />
				</div>
				<div>
					<label for="pol-scope" class="block text-[11px] font-medium text-[#374151] mb-1">Cakupan</label>
					<select id="pol-scope" bind:value={scopeType} class="w-full px-3 py-2 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#1B4332]">
						<option value="global">Global (Semua Akun Gratis)</option>
						<option value="owner">Khusus 1 Owner</option>
					</select>
				</div>
			</div>

			{#if scopeType === 'owner'}
				<div>
					<label for="pol-owner" class="block text-[11px] font-medium text-[#374151] mb-1">Pilih Target Owner *</label>
					<select id="pol-owner" bind:value={ownerId} required class="w-full px-3 py-2 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#1B4332]">
						<option value="">-- Pilih Owner --</option>
						{#each owners as o (o.ownerId)}
							<option value={o.ownerId}>{o.businessName} ({o.email})</option>
						{/each}
					</select>
				</div>
			{/if}

			<div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
				<div>
					<label for="pol-day" class="block text-[11px] font-medium text-[#374151] mb-1">Kuota Harian (USD)</label>
					<input id="pol-day" type="number" step="0.001" min="0" bind:value={dailyCreditUsd} class="w-full px-3 py-2 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#1B4332]" />
				</div>
				<div>
					<label for="pol-week" class="block text-[11px] font-medium text-[#374151] mb-1">Kuota Mingguan (USD)</label>
					<input id="pol-week" type="number" step="0.001" min="0" bind:value={weeklyCreditUsd} class="w-full px-3 py-2 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#1B4332]" />
				</div>
				<div>
					<label for="pol-beh" class="block text-[11px] font-medium text-[#374151] mb-1">Saat Kuota Habis</label>
					<select id="pol-beh" bind:value={exhaustedBehavior} class="w-full px-3 py-2 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#1B4332]">
						<option value="pause_ai">Jeda AI sementara</option>
						<option value="deterministic_only">Balasan standar (tanpa AI)</option>
					</select>
				</div>
				<div>
					<label for="pol-prio" class="block text-[11px] font-medium text-[#374151] mb-1">Prioritas</label>
					<input id="pol-prio" type="number" bind:value={priority} class="w-full px-3 py-2 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#1B4332]" />
				</div>
			</div>

			<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
				<div>
					<label for="pol-start" class="block text-[11px] font-medium text-[#374151] mb-1">Promo Mulai (Opsional)</label>
					<input id="pol-start" type="datetime-local" bind:value={promoStartsAt} class="w-full px-3 py-2 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#1B4332]" />
				</div>
				<div>
					<label for="pol-end" class="block text-[11px] font-medium text-[#374151] mb-1">Promo Berakhir (Opsional)</label>
					<input id="pol-end" type="datetime-local" bind:value={promoEndsAt} class="w-full px-3 py-2 text-xs font-inter text-[#111827] bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#1B4332]" />
				</div>
			</div>

			<div class="flex flex-wrap items-center gap-4">
				<label class="inline-flex items-center gap-2 cursor-pointer">
					<input type="checkbox" bind:checked={isUnlimited} />
					<span class="font-medium text-[#1B4332]">Aktifkan Mode Promo Unlimited</span>
				</label>
				<label class="inline-flex items-center gap-2 cursor-pointer">
					<input type="checkbox" bind:checked={isActive} />
					<span>Kebijakan Aktif</span>
				</label>
			</div>

			<div class="flex justify-end gap-2 pt-2 border-t border-[#D5E2D9]">
				<button type="button" onclick={() => (showForm = false)} class="px-3.5 py-2 rounded-xl bg-white border border-[#D1D5DB] text-[#4B5563] hover:bg-[#F7F8F6] cursor-pointer">Batal</button>
				<button type="submit" disabled={saving} class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white font-medium cursor-pointer disabled:opacity-50">
					<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<polyline points="20 6 9 17 4 12" />
					</svg>
					<span>{saving ? 'Menyimpan...' : 'Simpan Kebijakan'}</span>
				</button>
			</div>
		</form>
	{/if}
</section>
