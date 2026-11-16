import type { WASocket, WAMessage } from '../baileys.loader';
import {
  WhatsAppGroupContextExtractor,
  type WhatsAppGroupContext,
} from '../formatters/group-context.extractor';
import { QuotedMessageExtractor } from '../formatters/quoted-message.extractor';
import { InboundMentionNormalizer } from '../formatters/inbound-mention.normalizer';
import { JidPhoneResolver, type ResolvedJidIdentity } from './jid-phone.resolver';

export interface InboundWhatsAppMeta {
  remoteJid: string;
  externalMsgId: string;
  senderJid: string;
  senderIdentity: ResolvedJidIdentity;
  senderId: string;
  senderName: string;
  isGroup: boolean;
  groupCtx: WhatsAppGroupContext;
}

/**
 * Mengekstrak metadata pengirim (termasuk resolusi @lid ke nomor telepon),
 * konteks grup, teks kutipan, dan normalisasi tag mention pesan masuk.
 */
export class InboundMetaExtractor {
  static extractQuotedText(msg: WAMessage): string | undefined {
    const rawContent: any =
      msg.message?.ephemeralMessage?.message ||
      msg.message?.viewOnceMessage?.message ||
      msg.message?.viewOnceMessageV2?.message ||
      msg.message;
    return QuotedMessageExtractor.extractQuotedText(rawContent) || undefined;
  }

  static async extract(
    sock: WASocket,
    msg: WAMessage,
    botPhoneNumber: string
  ): Promise<InboundWhatsAppMeta | null> {
    const remoteJid = msg.key.remoteJid;
    if (!remoteJid || !msg.key.id) return null;

    const isGroup = remoteJid.endsWith('@g.us');
    const senderJid = msg.key.participant || remoteJid;
    const altJid = isGroup ? msg.key.participantAlt : msg.key.remoteJidAlt;

    const [senderIdentity, groupCtx] = await Promise.all([
      JidPhoneResolver.resolve(sock, senderJid, { remoteJid, altJid }),
      WhatsAppGroupContextExtractor.extract(sock, msg, botPhoneNumber),
    ]);

    return {
      remoteJid,
      externalMsgId: msg.key.id,
      senderJid: groupCtx.senderJid,
      senderIdentity,
      senderId: senderIdentity.senderId,
      senderName: msg.pushName || senderIdentity.displayName || senderIdentity.senderId,
      isGroup,
      groupCtx,
    };
  }

  static async normalizeInboundText(
    sock: WASocket,
    text: string,
    meta: InboundWhatsAppMeta,
    botPhoneNumber: string
  ): Promise<string> {
    return InboundMentionNormalizer.normalize({
      sock,
      text,
      remoteJid: meta.remoteJid,
      botPhoneNumber,
      mentionedJids: meta.groupCtx.mentionedJids,
    });
  }
}
