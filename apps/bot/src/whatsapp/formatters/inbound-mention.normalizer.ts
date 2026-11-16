import type { WASocket } from '../baileys.loader';
import {
  JidPhoneResolver,
  extractJidUserPart,
  isBotJid,
} from '../resolvers/jid-phone.resolver';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function replaceMentionToken(text: string, token: string, replacement: string): string {
  if (!token || !replacement || token === replacement) return text;
  const pattern = new RegExp(`(^|[^\\w])@${escapeRegex(token)}(?=$|[^\\w])`, 'gi');
  return text.replace(pattern, `$1@${replacement}`);
}

/**
 * Menormalisasi token @mention mentah (mis. @275479923789886 dari @lid) pada pesan masuk
 * menjadi label bot (@Asisten) atau nomor telepon/nama tampilan peserta sebelum dikirim ke AI.
 */
export class InboundMentionNormalizer {
  static async normalize(params: {
    sock: WASocket;
    text: string;
    remoteJid: string;
    botPhoneNumber: string;
    mentionedJids: string[];
    botMentionLabel?: string;
  }): Promise<string> {
    const { sock, remoteJid, botPhoneNumber, mentionedJids } = params;
    const rawText = params.text;
    if (!rawText || !mentionedJids.length) {
      return rawText;
    }

    const botLabel = params.botMentionLabel?.trim() || 'Asisten';
    let normalizedText = rawText.replace(/[\u2066-\u2069]/g, '');

    const uniqueJids = Array.from(new Set(mentionedJids.filter(Boolean)));
    for (const jid of uniqueJids) {
      const userPart = extractJidUserPart(jid);
      if (!userPart) continue;

      if (isBotJid(jid, sock, botPhoneNumber)) {
        normalizedText = replaceMentionToken(normalizedText, userPart, botLabel);
        continue;
      }

      const identity = await JidPhoneResolver.resolve(sock, jid, { remoteJid });
      const readableTarget = identity.phoneNumber || identity.displayName;
      if (readableTarget && readableTarget !== userPart) {
        normalizedText = replaceMentionToken(normalizedText, userPart, readableTarget);
      }
    }

    return normalizedText.trim();
  }
}
