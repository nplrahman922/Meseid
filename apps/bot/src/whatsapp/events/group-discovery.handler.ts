import type { WASocket } from '../baileys.loader';
import type { WhatsAppSessionEntry } from '../session/session.types';
import { sessionRegistry } from '../session/session.registry';
import { GroupMetadataCache } from '../resolvers/group-metadata.cache';
import { isBotJid } from '../resolvers/jid-phone.resolver';
import { apiClient, type DiscoveredWhatsAppGroup } from '../models/api.client';
import { whatsappLogger } from '../../logs';

const INITIAL_SYNC_DELAY_MS = 1500;

function resolveOwnerId(entry: WhatsAppSessionEntry): string | undefined {
  return (
    entry.config.ownerId ||
    (entry.sessionId.startsWith('owner_')
      ? entry.sessionId.replace(/^owner_/, '').replace(/_/g, '-')
      : undefined)
  );
}

function normalizeGroupList(rawGroups: Array<{ id?: string; subject?: string }>): DiscoveredWhatsAppGroup[] {
  const dedup = new Map<string, DiscoveredWhatsAppGroup>();
  for (const g of rawGroups) {
    const id = typeof g?.id === 'string' ? g.id.trim() : '';
    if (!id.endsWith('@g.us')) continue;
    const subject = typeof g?.subject === 'string' ? g.subject.trim() : '';
    dedup.set(id, { id, subject: subject || undefined });
  }
  return Array.from(dedup.values());
}

function extractParticipantJids(participant: any): string[] {
  if (!participant) return [];
  if (typeof participant === 'string') return [participant];
  if (typeof participant === 'object') {
    return [participant.id, participant.phoneNumber, participant.lid].filter(
      (v): v is string => typeof v === 'string' && v.trim().length > 0
    );
  }
  return [];
}

/**
 * Menangani auto-discovery grup WhatsApp (baik grup lama yang sudah diikuti sebelum jadi bot
 * maupun grup yang baru/ulang diundang) lewat groupFetchAllParticipating, groups.upsert,
 * dan group-participants.update.
 */
export class GroupDiscoveryHandler {
  static async fetchParticipatingGroups(sock: WASocket): Promise<DiscoveredWhatsAppGroup[]> {
    const fn = (sock as any).groupFetchAllParticipating;
    if (typeof fn !== 'function') return [];

    const result = await fn.call(sock);
    if (!result || typeof result !== 'object') return [];

    const items = Object.values(result) as Array<{ id?: string; subject?: string }>;
    return normalizeGroupList(items);
  }

  static async fetchGroupsForSession(sessionId: string): Promise<{
    connected: boolean;
    status: string;
    groups: DiscoveredWhatsAppGroup[];
  }> {
    const entry = sessionRegistry.get(sessionId);
    if (!entry || entry.isDestroyed || entry.status !== 'open') {
      return {
        connected: false,
        status: entry?.status || 'close',
        groups: [],
      };
    }

    const groups = await this.fetchParticipatingGroups(entry.sock);
    return {
      connected: true,
      status: entry.status,
      groups,
    };
  }

  static async syncGroupsToApi(
    entry: WhatsAppSessionEntry,
    groups: DiscoveredWhatsAppGroup[],
    source: 'connect' | 'groups_upsert' | 'participant_reinvite'
  ): Promise<number> {
    if (entry.isDestroyed || groups.length === 0) return 0;

    const ok = await apiClient.syncWhatsAppGroups({
      session_id: entry.sessionId,
      owner_id: resolveOwnerId(entry),
      phone_number: entry.phoneNumber,
      groups,
    });

    if (ok) {
      whatsappLogger.info(
        `Sinkronisasi ${groups.length} grup WhatsApp (${source}) untuk sesi '${entry.sessionId}' berhasil.`,
        { action: 'whatsapp_group_sync', source, sessionId: entry.sessionId, count: groups.length }
      );
    }
    return ok ? groups.length : 0;
  }

  static async syncAllParticipating(entry: WhatsAppSessionEntry): Promise<number> {
    if (entry.isDestroyed || entry.status !== 'open') return 0;
    try {
      const groups = await this.fetchParticipatingGroups(entry.sock);
      if (groups.length === 0) return 0;
      return await this.syncGroupsToApi(entry, groups, 'connect');
    } catch (err: any) {
      whatsappLogger.warn(
        `Gagal menarik daftar grup WhatsApp untuk sesi '${entry.sessionId}': ${err.message}`,
        { action: 'whatsapp_group_sync_warn', sessionId: entry.sessionId }
      );
      return 0;
    }
  }

  static scheduleInitialSync(entry: WhatsAppSessionEntry, delayMs: number = INITIAL_SYNC_DELAY_MS): void {
    setTimeout(() => {
      if (entry.isDestroyed || entry.status !== 'open') return;
      this.syncAllParticipating(entry).catch(() => {});
    }, delayMs);
  }

  static attach(entry: WhatsAppSessionEntry): void {
    const { sock } = entry;

    // 1. Grup baru diikuti atau diundang ke grup yang sebelumnya tidak ada di cache
    sock.ev.on('groups.upsert', async (rawGroups: any[]) => {
      if (entry.isDestroyed || !Array.isArray(rawGroups) || rawGroups.length === 0) return;
      const groups = normalizeGroupList(rawGroups);
      for (const g of groups) {
        GroupMetadataCache.clear(g.id);
      }
      await this.syncGroupsToApi(entry, groups, 'groups_upsert').catch(() => {});
    });

    // 2. Re-invite bot ke grup lama (sering kali Baileys hanya memancarkan group-participants.update)
    sock.ev.on('group-participants.update', async (ev: any) => {
      if (entry.isDestroyed || !ev?.id || !String(ev.id).endsWith('@g.us')) return;
      GroupMetadataCache.clear(ev.id);

      if (ev.action !== 'add' || !Array.isArray(ev.participants)) return;

      const botPhone = entry.phoneNumber || '';
      const includesBot = ev.participants.some((p: any) =>
        extractParticipantJids(p).some((jid) => isBotJid(jid, sock, botPhone))
      );
      if (!includesBot) return;

      const meta = await GroupMetadataCache.get(sock, ev.id);
      await this.syncGroupsToApi(
        entry,
        [{ id: ev.id, subject: meta?.subject }],
        'participant_reinvite'
      ).catch(() => {});
    });
  }
}
