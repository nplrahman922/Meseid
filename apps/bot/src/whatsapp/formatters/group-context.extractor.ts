import type { WASocket, WAMessage } from '../baileys.loader';
import {
  GroupMetadataCache,
  type CachedGroupParticipant,
} from '../resolvers/group-metadata.cache';
import {
  extractJidUserPart,
  isBotJid,
  isPhoneJid,
} from '../resolvers/jid-phone.resolver';
import { OutboundMentionBuilder } from './outbound-mention.builder';

export interface WhatsAppGroupContext {
  chatTitle?: string;
  isBotMentioned: boolean;
  isReplyToBot: boolean;
  senderJid: string;
  mentionedJids: string[];
  participants: CachedGroupParticipant[];
}

/**
 * Mengekstrak konteks grup WhatsApp (judul grup dengan cache, mention bot JID,
 * reply terhadap pesan bot, daftar peserta grup, serta opsi balasan quote & mention).
 */
export class WhatsAppGroupContextExtractor {
  static async extract(
    sock: WASocket,
    msg: WAMessage,
    botPhoneNumber: string
  ): Promise<WhatsAppGroupContext> {
    const remoteJid = msg.key.remoteJid || '';
    const senderJid = msg.key.participant || remoteJid;
    const isGroup = remoteJid.endsWith('@g.us');

    if (!isGroup) {
      return {
        isBotMentioned: false,
        isReplyToBot: false,
        senderJid,
        mentionedJids: [],
        participants: [],
      };
    }

    const msgContent: any =
      msg.message?.ephemeralMessage?.message ||
      msg.message?.viewOnceMessage?.message ||
      msg.message?.viewOnceMessageV2?.message ||
      msg.message;

    const contextInfo =
      msgContent?.extendedTextMessage?.contextInfo ||
      msgContent?.imageMessage?.contextInfo ||
      msgContent?.audioMessage?.contextInfo ||
      msgContent?.videoMessage?.contextInfo ||
      msgContent?.documentMessage?.contextInfo ||
      msgContent?.buttonsResponseMessage?.contextInfo ||
      msgContent?.templateButtonReplyMessage?.contextInfo ||
      msgContent?.listResponseMessage?.contextInfo;

    const mentionedJids: string[] = Array.isArray(contextInfo?.mentionedJid)
      ? contextInfo.mentionedJid
      : [];

    const isBotMentioned = mentionedJids.some((jid) => isBotJid(jid, sock, botPhoneNumber));
    const quotedParticipant = (contextInfo?.participant || '').replace(/:.*$/, '');
    const isReplyToBot = Boolean(quotedParticipant && isBotJid(quotedParticipant, sock, botPhoneNumber));

    const metadata = await GroupMetadataCache.get(sock, remoteJid);

    return {
      chatTitle: metadata?.subject,
      isBotMentioned,
      isReplyToBot,
      senderJid,
      mentionedJids,
      participants: metadata?.participants || [],
    };
  }

  static buildSendPayload(
    isGroup: boolean,
    text: string,
    senderJid?: string
  ): { text: string; mentions?: string[] } {
    if (!isGroup || !senderJid || !senderJid.includes('@')) {
      return { text };
    }
    const userPart = extractJidUserPart(senderJid);
    return OutboundMentionBuilder.build({
      isGroup,
      text,
      sender: {
        rawJid: senderJid,
        senderId: userPart,
        phoneNumber: isPhoneJid(senderJid) ? userPart : undefined,
        phoneJid: isPhoneJid(senderJid) ? senderJid : undefined,
      },
    });
  }
}
