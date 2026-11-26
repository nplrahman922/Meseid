import type { WASocket, WAMessage } from '../baileys.loader';
import type { ActionButton, OutboundChatAttachment } from '../models/types';
import { whatsAppView } from '../views/whatsapp.view';
import { OutboundMentionBuilder } from '../formatters/outbound-mention.builder';
import { getBotIdentifiers } from '../resolvers/jid-phone.resolver';
import type { InboundWhatsAppMeta } from '../resolvers/inbound-meta.extractor';
import { whatsappLogger } from '../../logs';

const MAX_WA_IMAGE_CAPTION = 4000;

/**
 * Mengirim lampiran gambar Knowledge Base sebagai foto native WhatsApp dengan pesan balasan
 * tepat berada di bawah foto (caption), mematuhi mention & quoted reply grup.
 */
export async function sendWhatsAppImagesWithCaption(params: {
  sock: WASocket;
  msg: WAMessage;
  imageAttachments: OutboundChatAttachment[];
  replyText?: string;
  actionButtons?: ActionButton[];
  meta: InboundWhatsAppMeta;
  botPhoneNumber: string;
}): Promise<{ textSentAsCaption: boolean }> {
  const { sock, msg, imageAttachments, replyText, actionButtons, meta, botPhoneNumber } = params;
  if (!Array.isArray(imageAttachments) || imageAttachments.length === 0) {
    return { textSentAsCaption: false };
  }

  const validImages = imageAttachments.filter((a) => Boolean(a?.data_base64 && a?.file_name));
  if (validImages.length === 0) {
    return { textSentAsCaption: false };
  }

  const formattedText = replyText ? whatsAppView.formatReplyWithActions(replyText, actionButtons) : '';
  const canUseCaption = Boolean(formattedText && formattedText.length <= MAX_WA_IMAGE_CAPTION);
  let textSentAsCaption = false;

  for (let i = 0; i < validImages.length; i++) {
    const att = validImages[i]!;
    const isLast = i === validImages.length - 1;
    const rawCaption = isLast && canUseCaption ? formattedText : (validImages.length > 1 ? att.caption || '' : '');
    const mentionPayload = rawCaption
      ? OutboundMentionBuilder.build({
          isGroup: meta.isGroup,
          text: rawCaption,
          sender: meta.senderIdentity,
          botIdentifiers: getBotIdentifiers(sock, botPhoneNumber),
          participants: meta.groupCtx.participants,
        })
      : { text: '' };

    try {
      await sock.sendMessage(
        meta.remoteJid,
        {
          image: Buffer.from(att.data_base64, 'base64'),
          mimetype: att.mime_type || 'image/jpeg',
          ...(mentionPayload.text ? { caption: mentionPayload.text } : {}),
          ...('mentions' in mentionPayload && mentionPayload.mentions?.length
            ? { mentions: mentionPayload.mentions }
            : {}),
        },
        meta.isGroup && i === 0 ? { quoted: msg } : undefined
      );
      if (isLast && canUseCaption && mentionPayload.text) {
        textSentAsCaption = true;
      }
    } catch (err: any) {
      whatsappLogger.warn(`Gagal mengirim foto KB WhatsApp (${att.file_name}): ${err.message}`, {
        chatId: meta.remoteJid,
        fileName: att.file_name,
      });
    }
  }

  return { textSentAsCaption };
}
