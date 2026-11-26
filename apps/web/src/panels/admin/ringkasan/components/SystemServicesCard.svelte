<script lang="ts">
	import type { AdminOverviewServicesHealth, AdminServiceProbe } from '../ringkasan.types';
	import { formatIdr, formatSyncTime } from '../ringkasan-api.service';

	interface Props {
		services: AdminOverviewServicesHealth | null;
		loading?: boolean;
	}

	let { services, loading = false }: Props = $props();

	function badgeClass(status?: AdminServiceProbe['status']): string {
		if (status === 'healthy') return 'bg-[#E8F9E6] text-[#0E6B2B] border-[#1ED10E]/30';
		if (status === 'degraded') return 'bg-amber-50 text-amber-800 border-amber-300';
		if (status === 'offline') return 'bg-red-50 text-red-700 border-red-200';
		return 'bg-neutral-100 text-neutral-600 border-neutral-200';
	}

	function dotClass(status?: AdminServiceProbe['status']): string {
		if (status === 'healthy') return 'bg-[#1ED10E]';
		if (status === 'degraded') return 'bg-amber-500';
		if (status === 'offline') return 'bg-red-500';
		return 'bg-neutral-400';
	}

	function statusLabel(status?: AdminServiceProbe['status']): string {
		if (status === 'healthy') return 'Healthy';
		if (status === 'degraded') return 'Degraded';
		if (status === 'offline') return 'Offline';
		return 'Nonaktif';
	}
</script>

<section aria-label="Status Infrastruktur dan Oracle" class="bg-white rounded-2xl border border-[#E5E7EB] p-5 space-y-4">
	<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
		<div>
			<h2 class="text-sm font-intel font-semibold text-[#111111]">
				Infrastruktur Live, Oracle Kurs &amp; Sinkronisasi Katalog AI
			</h2>
			<p class="text-xs font-inter text-[#6B7280] mt-0.5">
				Hasil ping langsung ke layanan inti platform serta jadwal pembaruan oracle terakhir.
			</p>
		</div>
	</div>

	{#if loading && !services}
		<div class="grid grid-cols-1 md:grid-cols-5 gap-3">
			{#each [1, 2, 3, 4, 5] as _}
				<div class="h-24 rounded-xl bg-neutral-100 animate-pulse"></div>
			{/each}
		</div>
	{:else if services}
		<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
			<!-- Database -->
			<div class="rounded-xl border border-[#E5E7EB] p-3.5 space-y-2 bg-[#FAFAFA]/60">
				<div class="flex items-center justify-between gap-2">
					<span class="text-xs font-inter font-semibold text-[#111111]">PostgreSQL</span>
					<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border {badgeClass(services.database.status)}">
						<span class="w-1.5 h-1.5 rounded-full {dotClass(services.database.status)}"></span>
						{statusLabel(services.database.status)}
					</span>
				</div>
				<div class="text-xs font-inter text-[#4B5563]">
					Latensi query: <strong class="text-[#111111]">{services.database.latencyMs ?? 0} ms</strong>
				</div>
				<div class="text-[11px] font-inter text-[#9CA3AF] truncate">{services.database.detail || 'RLS aktif'}</div>
			</div>

			<!-- Redis -->
			<div class="rounded-xl border border-[#E5E7EB] p-3.5 space-y-2 bg-[#FAFAFA]/60">
				<div class="flex items-center justify-between gap-2">
					<span class="text-xs font-inter font-semibold text-[#111111]">Redis Cache</span>
					<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border {badgeClass(services.redis.status)}">
						<span class="w-1.5 h-1.5 rounded-full {dotClass(services.redis.status)}"></span>
						{statusLabel(services.redis.status)}
					</span>
				</div>
				<div class="text-xs font-inter text-[#4B5563]">
					Ping: <strong class="text-[#111111]">{services.redis.latencyMs !== null ? `${services.redis.latencyMs} ms` : '—'}</strong>
				</div>
				<div class="text-[11px] font-inter text-[#9CA3AF] truncate">{services.redis.detail || '—'}</div>
			</div>

			<!-- Bot Gateway -->
			<div class="rounded-xl border border-[#E5E7EB] p-3.5 space-y-2 bg-[#FAFAFA]/60">
				<div class="flex items-center justify-between gap-2">
					<span class="text-xs font-inter font-semibold text-[#111111]">Bot Gateway</span>
					<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border {badgeClass(services.botGateway.status)}">
						<span class="w-1.5 h-1.5 rounded-full {dotClass(services.botGateway.status)}"></span>
						{statusLabel(services.botGateway.status)}
					</span>
				</div>
				<div class="text-xs font-inter text-[#4B5563]">
					Latensi: <strong class="text-[#111111]">{services.botGateway.latencyMs !== null ? `${services.botGateway.latencyMs} ms` : '—'}</strong>
				</div>
				<div class="text-[11px] font-inter text-[#9CA3AF] truncate">
					{services.botGateway.detail || 'WA & Telegram'}
				</div>
			</div>

			<!-- FX Oracle -->
			<div class="rounded-xl border border-[#E5E7EB] p-3.5 space-y-2 bg-[#FAFAFA]/60">
				<div class="flex items-center justify-between gap-2">
					<span class="text-xs font-inter font-semibold text-[#111111]">FX Oracle USD</span>
					<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border {services.lastFxSyncAt ? 'bg-[#E8F9E6] text-[#0E6B2B] border-[#1ED10E]/30' : 'bg-amber-50 text-amber-800 border-amber-300'}">
						Live
					</span>
				</div>
				<div class="text-xs font-inter font-semibold text-[#0E6B2B]">
					1 USD = {formatIdr(services.fxRateIdr)}
				</div>
				<div class="text-[11px] font-inter text-[#9CA3AF] truncate" title={services.fxSource || ''}>
					{formatSyncTime(services.lastFxSyncAt)}
				</div>
			</div>

			<!-- AI Model Catalog -->
			<div class="rounded-xl border border-[#E5E7EB] p-3.5 space-y-2 bg-[#FAFAFA]/60">
				<div class="flex items-center justify-between gap-2">
					<span class="text-xs font-inter font-semibold text-[#111111]">Katalog AI</span>
					<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border bg-[#E8F9E6] text-[#0E6B2B] border-[#1ED10E]/30">
						{services.aiModelsEnabled}/{services.aiModelsTotal}
					</span>
				</div>
				<div class="text-xs font-inter text-[#4B5563]">
					Model aktif: <strong class="text-[#111111]">{services.aiModelsEnabled}</strong> dari {services.aiModelsTotal}
				</div>
				<div class="text-[11px] font-inter text-[#9CA3AF] truncate">
					Sync: {formatSyncTime(services.lastAiCatalogSyncAt)}
				</div>
			</div>
		</div>
	{/if}
</section>
