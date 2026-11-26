import type { WASocket } from '../baileys.loader';
import { GroupMetadataCache } from './group-metadata.cache';

export interface ResolvedJidIdentity {
  rawJid: string;
  senderId: string;
  phoneNumber?: string;
  phoneJid?: string;
  displayName?: string;
}

const PN_CACHE_TTL_MS = 30 * 60 * 1000;
const lidToPhoneCache = new Map<string, { phoneJid: string; expiresAt: number }>();

export function extractJidUserPart(jid?: string): string {
  if (!jid) return '';
  return jid.split('@')[0].split(':')[0].trim();
}

function stripJidDevice(jid: string): string {
  const atIdx = jid.indexOf('@');
  if (atIdx === -1) return jid.trim();
  const user = extractJidUserPart(jid);
  const domain = jid.slice(atIdx + 1).trim();
  return user && domain ? `${user}@${domain}` : jid.trim();
}

export function isPhoneJid(jid?: string): boolean {
  return Boolean(jid && (jid.endsWith('@s.whatsapp.net') || jid.endsWith('@c.us')));
}

export function getBotIdentifiers(sock: WASocket, botPhoneNumber: string): string[] {
  const cleanBotNum = botPhoneNumber.replace(/[^0-9]/g, '');
  const sockIdNum = extractJidUserPart((sock as any).user?.id).replace(/[^0-9]/g, '');
  const sockLidUser = extractJidUserPart((sock as any).user?.lid);
  return Array.from(new Set([cleanBotNum, sockIdNum, sockLidUser].filter(Boolean)));
}

export function isBotJid(jid: string, sock: WASocket, botPhoneNumber: string): boolean {
  const userPart = extractJidUserPart(jid);
  if (!userPart) return false;
  return getBotIdentifiers(sock, botPhoneNumber).includes(userPart);
}

function cacheLidPhone(lidKey: string, phoneJid: string): void {
  if (!lidKey || !phoneJid) return;
  if (lidToPhoneCache.size >= 5000) {
    const firstKey = lidToPhoneCache.keys().next().value;
    if (firstKey) lidToPhoneCache.delete(firstKey);
  }
  lidToPhoneCache.set(lidKey, { phoneJid, expiresAt: Date.now() + PN_CACHE_TTL_MS });
}

function buildPhoneIdentity(rawJid: string, pnSource: string, displayName?: string): ResolvedJidIdentity {
  const phoneNumber = extractJidUserPart(pnSource).replace(/[^0-9]/g, '');
  const phoneJid = phoneNumber ? `${phoneNumber}@s.whatsapp.net` : undefined;
  return {
    rawJid,
    senderId: phoneNumber || extractJidUserPart(rawJid),
    phoneNumber: phoneNumber || undefined,
    phoneJid,
    displayName,
  };
}

/**
 * Menyelesaikan WhatsApp JID (@lid atau @s.whatsapp.net) menjadi nomor telepon kanonik
 * melalui envelope Alt JID Baileys v7, signalRepository.lidMapping, dan metadata grup.
 */
export class JidPhoneResolver {
  static async resolve(
    sock: WASocket,
    jid: string,
    options?: { remoteJid?: string; altJid?: string }
  ): Promise<ResolvedJidIdentity> {
    const rawJid = jid.trim();
    if (isPhoneJid(rawJid)) {
      return buildPhoneIdentity(rawJid, rawJid);
    }

    const lidUser = extractJidUserPart(rawJid);
    const lidKey = lidUser ? `${lidUser}@lid` : rawJid;

    if (isPhoneJid(options?.altJid)) {
      const identity = buildPhoneIdentity(rawJid, options!.altJid!);
      if (identity.phoneJid) cacheLidPhone(lidKey, identity.phoneJid);
      return identity;
    }

    const cached = lidToPhoneCache.get(lidKey);
    if (cached && cached.expiresAt > Date.now()) {
      return buildPhoneIdentity(rawJid, cached.phoneJid);
    }

    const lidMapping = (sock as any).signalRepository?.lidMapping;
    if (rawJid.endsWith('@lid') && typeof lidMapping?.getPNForLID === 'function') {
      try {
        const resolvedPn =
          (await lidMapping.getPNForLID(rawJid)) ||
          (lidKey !== rawJid ? await lidMapping.getPNForLID(lidKey) : null);
        if (resolvedPn) {
          const identity = buildPhoneIdentity(rawJid, resolvedPn);
          if (identity.phoneJid) cacheLidPhone(lidKey, identity.phoneJid);
          return identity;
        }
      } catch {
        // Lanjut ke fallback metadata grup jika signalRepository gagal
      }
    }

    let displayName: string | undefined;
    if (options?.remoteJid?.endsWith('@g.us')) {
      const participant = await GroupMetadataCache.findParticipant(sock, options.remoteJid, rawJid);
      displayName = participant?.displayName;
      if (participant?.phoneNumber) {
        const identity = buildPhoneIdentity(rawJid, participant.phoneNumber, displayName);
        if (identity.phoneJid) cacheLidPhone(lidKey, identity.phoneJid);
        return identity;
      }
    }

    return { rawJid, senderId: lidUser || rawJid, displayName };
  }

  static async resolveOutboundRecipient(sock: WASocket, recipientId: string): Promise<string> {
    const trimmed = recipientId.trim();
    if (!trimmed) return trimmed;
    if (trimmed.endsWith('@g.us')) return trimmed;
    if (isPhoneJid(trimmed)) return stripJidDevice(trimmed);

    const resolved = await this.resolve(sock, trimmed.includes('@') ? trimmed : `${trimmed}@lid`);
    if (resolved.phoneJid) return resolved.phoneJid;
    if (trimmed.includes('@')) return trimmed;

    const cleanNumber = trimmed.replace(/[^0-9]/g, '');
    return `${cleanNumber}@s.whatsapp.net`;
  }

  static clearCache(): void {
    lidToPhoneCache.clear();
  }
}
