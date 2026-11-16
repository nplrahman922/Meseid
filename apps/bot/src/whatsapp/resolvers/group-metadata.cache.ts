import type { WASocket } from '../baileys.loader';

export interface CachedGroupParticipant {
  id: string;
  lid?: string;
  phoneNumber?: string;
  displayName?: string;
}

export interface CachedGroupMetadata {
  subject?: string;
  participants: CachedGroupParticipant[];
  expiresAt: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const metadataCache = new Map<string, CachedGroupMetadata>();

function normalizeUserToken(jidOrToken?: string): string {
  if (!jidOrToken) return '';
  return jidOrToken.split('@')[0].split(':')[0].trim();
}

/**
 * Mengambil dan meng-cache metadata grup WhatsApp (judul dan daftar peserta)
 * untuk dipakai bersama oleh ekstraktor konteks grup dan resolver LID->PN.
 */
export class GroupMetadataCache {
  static async get(sock: WASocket, remoteJid: string): Promise<CachedGroupMetadata | undefined> {
    if (!remoteJid.endsWith('@g.us')) return undefined;

    const cached = metadataCache.get(remoteJid);
    if (cached && cached.expiresAt > Date.now()) {
      return cached;
    }

    try {
      const metadata = await (sock as any).groupMetadata?.(remoteJid);
      if (!metadata) return undefined;

      const participants: CachedGroupParticipant[] = Array.isArray(metadata.participants)
        ? metadata.participants.map((p: any) => ({
            id: String(p.id || ''),
            lid: p.lid ? String(p.lid) : undefined,
            phoneNumber: p.phoneNumber ? String(p.phoneNumber) : undefined,
            displayName: (p.name || p.notify || '').trim() || undefined,
          }))
        : [];

      const entry: CachedGroupMetadata = {
        subject: typeof metadata.subject === 'string' ? metadata.subject.trim() || undefined : undefined,
        participants,
        expiresAt: Date.now() + CACHE_TTL_MS,
      };
      metadataCache.set(remoteJid, entry);
      return entry;
    } catch {
      return undefined;
    }
  }

  static async getSubject(sock: WASocket, remoteJid: string): Promise<string | undefined> {
    const entry = await this.get(sock, remoteJid);
    return entry?.subject;
  }

  static async findParticipant(
    sock: WASocket,
    remoteJid: string,
    jidOrUser: string
  ): Promise<CachedGroupParticipant | undefined> {
    const targetToken = normalizeUserToken(jidOrUser);
    if (!targetToken) return undefined;

    const entry = await this.get(sock, remoteJid);
    if (!entry) return undefined;

    return entry.participants.find((p) => {
      const idToken = normalizeUserToken(p.id);
      const lidToken = normalizeUserToken(p.lid);
      const pnToken = normalizeUserToken(p.phoneNumber);
      return idToken === targetToken || lidToken === targetToken || pnToken === targetToken;
    });
  }

  static clear(remoteJid?: string): void {
    if (remoteJid) {
      metadataCache.delete(remoteJid);
      return;
    }
    metadataCache.clear();
  }
}
