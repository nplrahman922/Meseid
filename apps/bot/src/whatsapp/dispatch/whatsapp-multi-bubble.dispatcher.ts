import type { WASocket, WAMessage } from '../baileys.loader';
import type { ActionButton, InboundApiResponse, OutboundChatAttachment } from '../models/types';
import type { InboundWhatsAppMeta } from '../resolvers/inbound-meta.extractor';
import { sendWhatsAppImagesWithCaption } from './outbound-image.dispatcher';
import {
  calculateInterBubbleDelayMs,
  pickImageBubbleIndex,
  resolveOrderedReplyBubbles,
} from '../../common/multi-bubble.helper';

export interface WhatsAppMultiBubbleHandlers {
  sendFormattedReply: (params: {
    sock: WASocket;
    msg: WAMessage;
    replyText: string;
    actionButtons?: ActionButton[];
    meta: InboundWhatsAppMeta;
    botPhoneNumber: string;
    quoteOriginal?: boolean;
  }) => Promise<void>;
  sendDocumentAttachments: (params: {
    sock: WASocket;
    msg: WAMessage;
    attachments?: OutboundChatAttachment[];
    meta: InboundWhatsAppMeta;
  }) => Promise<void>;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Mengirim respons API ke WhatsApp secara natural (1 hingga 3 bubble berurutan)
 * dengan jeda presence 'composing', memasangkan foto KB pada bubble yang tepat.
 */
export async function sendWhatsAppMultiBubbleResponse(
  params: {
    sock: WASocket;
    msg: WAMessage;
    response: InboundApiResponse;
    meta: InboundWhatsAppMeta;
    botPhoneNumber: string;
  },
  handlers: WhatsAppMultiBubbleHandlers
): Promise<void> {
  const { sock, msg, response, meta, botPhoneNumber } = params;
  const allAttachments = Array.isArray(response.attachments) ? response.attachments : [];
  const imageAttachments = allAttachments.filter((a) => a.kind === 'image');
  const docAttachments = allAttachments.filter((a) => a.kind !== 'image');
  const bubbles = resolveOrderedReplyBubbles(response.reply_text, response.reply_bubbles);
  const sleepFn = handlers.sleep ?? defaultSleep;

  if (bubbles.length === 0) {
    if (imageAttachments.length > 0) {
      await sendWhatsAppImagesWithCaption({
        sock,
        msg,
        imageAttachments,
        replyText: undefined,
        actionButtons: response.action_buttons,
        meta,
        botPhoneNumber,
      });
    }
    if (docAttachments.length > 0) {
      await handlers.sendDocumentAttachments({ sock, msg, attachments: docAttachments, meta });
    }
    return;
  }

  const imageBubbleIdx = imageAttachments.length > 0 ? pickImageBubbleIndex(bubbles) : -1;

  for (let i = 0; i < bubbles.length; i++) {
    const bubbleText = bubbles[i]!;
    const isFirst = i === 0;
    const isLast = i === bubbles.length - 1;
    const bubbleActions = isLast ? response.action_buttons : undefined;

    if (!isFirst) {
      if (!meta.isGroup) {
        await sock.sendPresenceUpdate('composing', meta.remoteJid).catch(() => {});
      }
      await sleepFn(calculateInterBubbleDelayMs(bubbleText));
    }

    if (i === imageBubbleIdx) {
      const imgRes = await sendWhatsAppImagesWithCaption({
        sock,
        msg,
        imageAttachments,
        replyText: bubbleText,
        actionButtons: bubbleActions,
        meta,
        botPhoneNumber,
      });
      if (!imgRes.textSentAsCaption) {
        await handlers.sendFormattedReply({
          sock,
          msg,
          replyText: bubbleText,
          actionButtons: bubbleActions,
          meta,
          botPhoneNumber,
          quoteOriginal: isFirst,
        });
      }
    } else {
      await handlers.sendFormattedReply({
        sock,
        msg,
        replyText: bubbleText,
        actionButtons: bubbleActions,
        meta,
        botPhoneNumber,
        quoteOriginal: isFirst,
      });
    }
  }

  if (docAttachments.length > 0) {
    await handlers.sendDocumentAttachments({ sock, msg, attachments: docAttachments, meta });
  }
}
