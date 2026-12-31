import type { WhatsAppSessionEntry } from '../session/session.types';
import { GroupMetadataCache } from '../resolvers/group-metadata.cache';
import { isBotJid } from '../resolvers/jid-phone.resolver';
import {
  filterMembersByWelcomeCooldown,
  resolveGroupWelcomeFromApi,
  type GroupWelcomeMemberPayload,
} from '../../common/group-welcome.client';
import { whatsappLogger } from '../../logs';

const DEFAULT_BATCH_WINDOW_MS = 4000;

interface PendingGroupBatch {
  members: Map<string, GroupWelcomeMemberPayload & { rawJid: string }>;
  timer: ReturnType<typeof setTimeout>;
}

const pendingBatches = new Map<string, PendingGroupBatch>();

function resolveOwnerId(entry: WhatsAppSessionEntry): string | undefined {
  return (
    entry.config.ownerId ||
    (entry.sessionId.startsWith('owner_')
      ? entry.sessionId.replace(/^owner_/, '').replace(/_/g, '-')
      : undefined)
  );
}

export function extractNewParticipantRecords(
  rawParticipants: any[],
  isBotChecker: (jid: string) => boolean
): Array<GroupWelcomeMemberPayload & { rawJid: string }> {
  const out: Array<GroupWelcomeMemberPayload & { rawJid: string }> = [];

  for (const p of rawParticipants) {
    const rawJid =
      typeof p === 'string'
        ? p.trim()
        : typeof p === 'object' && p
          ? String(p.id || p.phoneNumber || p.lid || '').trim()
          : '';
    if (!rawJid || !rawJid.includes('@')) continue;

    const allCandidateJids =
      typeof p === 'object' && p
        ? [p.id, p.phoneNumber, p.lid].filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        : [rawJid];

    if (allCandidateJids.some((jid) => isBotChecker(jid))) {
      continue;
    }

    const phoneSource =
      typeof p === 'object' && p?.phoneNumber
        ? String(p.phoneNumber)
        : rawJid;
    const rawUser = phoneSource.split('@')[0].split(':')[0].trim();
    const digits = rawUser.replace(/[^0-9]/g, '');
    const displayName =
      typeof p === 'object' && (p.notify || p.name)
        ? String(p.notify || p.name).trim()
        : undefined;

    out.push({
      id: rawJid,
      rawJid,
      name: displayName || (digits ? `+${digits}` : undefined),
      mentionToken: `@${digits || rawUser}`,
    });
  }

  return out;
}

/**
 * Handler khusus sapaan otomatis member baru pada grup WhatsApp (group-participants.update action='add').
 * Mendukung batching join bersamaan (4 detik), anti-spam cooldown 60 menit, jeda natural, dan native @mention.
 */
export class GroupWelcomeHandler {
  static attach(entry: WhatsAppSessionEntry, batchWindowMs = DEFAULT_BATCH_WINDOW_MS): void {
    const { sock } = entry;

    sock.ev.on('group-participants.update', (ev: any) => {
      if (entry.isDestroyed || entry.status !== 'open') return;
      if (!ev?.id || !String(ev.id).endsWith('@g.us')) return;
      if (ev.action !== 'add' || !Array.isArray(ev.participants) || ev.participants.length === 0) {
        return;
      }

      const groupJid = String(ev.id).trim();
      const botPhone = entry.phoneNumber || '';
      const newRecords = extractNewParticipantRecords(ev.participants, (jid) =>
        isBotJid(jid, sock, botPhone)
      );
      if (newRecords.length === 0) return;

      const batchKey = `${entry.sessionId}:${groupJid}`;
      let batch = pendingBatches.get(batchKey);
      if (!batch) {
        const timer = setTimeout(() => {
          void this.flushBatch(entry, groupJid, batchKey);
        }, batchWindowMs);
        batch = { members: new Map(), timer };
        pendingBatches.set(batchKey, batch);
      }

      for (const rec of newRecords) {
        batch.members.set(rec.rawJid, rec);
      }
    });
  }

  private static async flushBatch(
    entry: WhatsAppSessionEntry,
    groupJid: string,
    batchKey: string
  ): Promise<void> {
    const batch = pendingBatches.get(batchKey);
    pendingBatches.delete(batchKey);
    if (!batch || entry.isDestroyed || entry.status !== 'open') return;

    const candidates = Array.from(batch.members.values());
    if (candidates.length === 0) return;

    try {
      const freshMembers = await filterMembersByWelcomeCooldown(
        'whatsapp',
        entry.sessionId,
        groupJid,
        candidates
      );
      if (freshMembers.length === 0) return;

      const meta = await GroupMetadataCache.get(entry.sock, groupJid).catch(() => undefined);
      const groupName = meta?.subject || groupJid;

      const resolved = await resolveGroupWelcomeFromApi({
        channel: 'whatsapp',
        session_id: entry.sessionId,
        owner_id: resolveOwnerId(entry),
        phone_number: entry.phoneNumber,
        group_id: groupJid,
        group_name: groupName,
        new_members: freshMembers.map((m) => ({
          id: m.id,
          name: m.name,
          mentionToken: m.mentionToken,
        })),
      });

      if (!resolved.should_send || !resolved.message || entry.isDestroyed) return;

      const delayMs = Math.max(0, Math.min(30, Number(resolved.delay_seconds ?? 3))) * 1000;
      if (delayMs > 0) {
        await new Promise((r) => setTimeout(r, delayMs));
      }

      if (entry.isDestroyed || entry.status !== 'open') return;

      const mentionJids = resolved.mention_member
        ? freshMembers.map((m) => m.id).filter((jid) => jid.includes('@'))
        : [];

      await entry.sock.sendMessage(groupJid, {
        text: resolved.message,
        ...(mentionJids.length > 0 ? { mentions: mentionJids } : {}),
      });

      whatsappLogger.info(
        `Sapaan grup WhatsApp terkirim ke '${groupName}' (${freshMembers.length} member baru).`,
        { action: 'whatsapp_group_welcome_sent', sessionId: entry.sessionId, groupJid }
      );
    } catch (err: any) {
      whatsappLogger.warn(
        `Gagal mengirim sapaan grup WhatsApp (${groupJid}): ${err.message}`,
        { action: 'whatsapp_group_welcome_warn', sessionId: entry.sessionId, groupJid }
      );
    }
  }
}
