import { createModuleLogger } from '../logger';

export const whatsappLogger = createModuleLogger('whatsapp');

export function logWhatsAppConnected(sessionId: string, phoneNumber?: string): void {
  whatsappLogger.info(`WhatsApp sesi '${sessionId}' terhubung (${phoneNumber || 'Nomor tersambung'}).`, {
    action: 'whatsapp_connected',
    sessionId,
    phoneNumber,
  });
}

export function logWhatsAppDisconnected(sessionId: string, reason?: string): void {
  whatsappLogger.warn(`WhatsApp sesi '${sessionId}' terputus. Alasan: ${reason || 'Unknown'}`, {
    action: 'whatsapp_disconnected',
    sessionId,
    reason,
  });
}

export function logWhatsAppQrGenerated(sessionId: string): void {
  whatsappLogger.info(`QR Code baru di-generate untuk sesi '${sessionId}'. Menunggu scan WhatsApp.`, {
    action: 'whatsapp_qr_generated',
    sessionId,
  });
}

export function logWhatsAppMessageReceived(
  sessionId: string,
  externalMsgId: string,
  senderId: string,
  text: string,
  chatId: string
): void {
  whatsappLogger.info(`Pesan masuk WhatsApp diterima dari ${senderId}`, {
    action: 'message_received',
    sessionId,
    externalMsgId,
    senderId,
    chatId,
    textLength: text?.length || 0,
  });
}

export function logWhatsAppMediaReceived(
  sessionId: string,
  externalMsgId: string,
  senderId: string,
  mediaType: string,
  chatId: string
): void {
  whatsappLogger.info(`Media (${mediaType}) masuk WhatsApp dari ${senderId}`, {
    action: 'media_received',
    sessionId,
    externalMsgId,
    senderId,
    mediaType,
    chatId,
  });
}

export function logWhatsAppCallbackReceived(
  sessionId: string,
  callbackData: string,
  senderId: string
): void {
  whatsappLogger.info(`Aksi callback WhatsApp dipilih oleh ${senderId}: "${callbackData}"`, {
    action: 'callback_received',
    sessionId,
    senderId,
    callbackData,
  });
}

export function logWhatsAppError(sessionId: string, message: string, error?: any): void {
  whatsappLogger.error(`Error pada sesi WhatsApp '${sessionId}': ${message}`, error, {
    action: 'whatsapp_error',
    sessionId,
  });
}
