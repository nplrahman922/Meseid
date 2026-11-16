import type { CachedGroupParticipant } from '../resolvers/group-metadata.cache';
import {
  extractJidUserPart,
  isPhoneJid,
  type ResolvedJidIdentity,
} from '../resolvers/jid-phone.resolver';

export interface OutboundMentionInput {
  isGroup: boolean;
  text: string;
  sender?: ResolvedJidIdentity;
  botIdentifiers?: string[];
  participants?: CachedGroupParticipant[];
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function replaceAtToken(text: string, token: string, replacement: string): string {
  const pattern = new RegExp(`(^|[^\\w])@${escapeRegex(token)}(?=$|[^\\w])`, 'gi');
  return text.replace(pattern, `$1@${replacement}`);
}

/**
 * Menyusun payload teks dan daftar JID mentions untuk balasan grup WhatsApp.
 * Memprioritaskan nomor telepon (@s.whatsapp.net) bila tersedia dan memastikan setiap
 * token @id pada teks sinkron dengan contextInfo.mentionedJid.
 */
export class OutboundMentionBuilder {
  static build(input: OutboundMentionInput): { text: string; mentions?: string[] } {
    const { isGroup, sender, participants = [], botIdentifiers = [] } = input;
    if (!isGroup || !sender || !sender.rawJid.includes('@')) {
      return { text: input.text };
    }

    let formattedText = input.text;
    const mentionsSet = new Set<string>();

    const targetMentionJid = isPhoneJid(sender.rawJid)
      ? sender.rawJid
      : sender.phoneJid || sender.rawJid;
    const targetMentionUser = sender.phoneNumber || extractJidUserPart(sender.rawJid);

    if (targetMentionUser && !formattedText.includes(`@${targetMentionUser}`)) {
      const warningBodyPattern =
        /(Peringatan untuk\s+|Pemberitahuan untuk\s+)@[^\n]+?(:\s*(?:Mohon|Harap|Tolong|Pesan|Konten|Jangan|Dilarang)\b)/i;
      if (warningBodyPattern.test(formattedText)) {
        formattedText = formattedText.replace(
          warningBodyPattern,
          `$1@${targetMentionUser}$2`
        );
      } else {
        formattedText = formattedText.replace(
          /(Peringatan untuk\s+|Pemberitahuan untuk\s+)@[^:\n]+(:)/i,
          `$1@${targetMentionUser}$2`
        );
      }
    }

    // Hapus/ubah kebocoran token ID bot sendiri (mis. @275479923789886) agar tidak tampil sebagai angka mati
    for (const botId of botIdentifiers) {
      if (botId && formattedText.includes(`@${botId}`)) {
        formattedText = replaceAtToken(formattedText, botId, 'Asisten');
      }
    }

    // Sinkronkan token @<angka> lain pada teks balasan agar menjadi tag aktif atau nomor HP valid
    const atTokens = Array.from(formattedText.matchAll(/(?:^|[^\w])@(\d{7,20})(?=$|[^\w])/g)).map(
      (m) => m[1]
    );

    const rawSenderUser = extractJidUserPart(sender.rawJid);
    for (const token of atTokens) {
      if (token === rawSenderUser || token === sender.phoneNumber) {
        if (sender.phoneNumber && token !== sender.phoneNumber) {
          formattedText = replaceAtToken(formattedText, token, sender.phoneNumber);
        }
        mentionsSet.add(targetMentionJid);
        continue;
      }

      const matched = participants.find(
        (p) =>
          extractJidUserPart(p.id) === token ||
          extractJidUserPart(p.lid) === token ||
          extractJidUserPart(p.phoneNumber) === token
      );
      if (!matched) continue;

      const cleanPn = extractJidUserPart(matched.phoneNumber).replace(/[^0-9]/g, '');
      if (cleanPn) {
        if (token !== cleanPn) {
          formattedText = replaceAtToken(formattedText, token, cleanPn);
        }
        mentionsSet.add(`${cleanPn}@s.whatsapp.net`);
      } else {
        mentionsSet.add(matched.lid || matched.id);
      }
    }

    mentionsSet.add(targetMentionJid);
    return {
      text: formattedText,
      mentions: Array.from(mentionsSet),
    };
  }
}
