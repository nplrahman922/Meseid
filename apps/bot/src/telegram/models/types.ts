export interface ActionButton {
  label: string;
  callback_data: string;
}

export interface InboundMessagePayload {
  channel: 'telegram';
  bot_id: string;
  bot_username?: string;
  external_message_id: string;
  sender_id: string;
  sender_name: string;
  sender_username?: string;
  chat_id: string;
  chat_title?: string;
  chat_type: 'private' | 'group' | 'supergroup' | 'channel';
  message_type: 'text' | 'photo' | 'document' | 'callback' | 'audio';
  text?: string;
  quoted_text?: string;
  is_bot_mentioned?: boolean;
  is_reply_to_bot?: boolean;
  callback_data?: string;
  attachments?: Array<{
    file_id: string;
    file_name?: string;
    file_type: string;
    mime_type?: string;
    file_size?: number;
    data_base64?: string;
  }>;
  timestamp: number;
}

export interface OutboundChatAttachment {
  file_name: string;
  mime_type: string;
  data_base64: string;
  kind?: 'document' | 'image';
  caption?: string;
  document_id?: string;
  version_no?: number;
  kb_id?: string;
  media_id?: string;
}

export interface InboundApiResponse {
  status: 'success' | 'error' | 'ignored';
  reply_text?: string;
  reply_bubbles?: string[];
  action_buttons?: ActionButton[];
  attachments?: OutboundChatAttachment[];
  error?: string;
}

export interface OutboundMessagePayload {
  channel: 'telegram';
  bot_id?: string;
  recipient_id: string;
  message: string;
  options?: {
    parse_mode?: 'HTML' | 'Markdown' | 'MarkdownV2';
    action_buttons?: ActionButton[];
  };
}

export interface OutboundApiResponse {
  success: boolean;
  message_id?: number;
  error?: string;
}

export interface BotInstanceConfig {
  botId: string;
  token: string;
  mode?: 'polling' | 'webhook';
  webhookUrl?: string;
  ownerId?: string;
}
