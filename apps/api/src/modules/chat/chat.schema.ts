import { t } from "elysia";

export const InboundMessageSchema = t.Object({
  channel: t.Union([t.Literal("telegram"), t.Literal("whatsapp")]),
  bot_id: t.String({ minLength: 1 }),
  bot_username: t.Optional(t.String()),
  external_message_id: t.String({ minLength: 1 }),
  sender_id: t.String({ minLength: 1 }),
  sender_name: t.String(),
  sender_username: t.Optional(t.String()),
  chat_id: t.String({ minLength: 1 }),
  chat_title: t.Optional(t.String()),
  chat_type: t.String(),
  message_type: t.String(),
  text: t.Optional(t.String()),
  quoted_text: t.Optional(t.String()),
  is_bot_mentioned: t.Optional(t.Boolean()),
  is_reply_to_bot: t.Optional(t.Boolean()),
  is_from_me: t.Optional(t.Boolean()),
  callback_data: t.Optional(t.String()),
  attachments: t.Optional(
    t.Array(
      t.Object({
        file_id: t.Optional(t.String()),
        file_name: t.Optional(t.String()),
        file_type: t.String(),
        mime_type: t.Optional(t.String()),
        file_size: t.Optional(t.Number()),
        data_base64: t.Optional(t.String()),
      })
    )
  ),
  timestamp: t.Number(),
});

export type InboundMessageInput = typeof InboundMessageSchema.static;

export interface OutboundChatAttachment {
  file_name: string;
  mime_type: string;
  data_base64: string;
  kind?: "document" | "image";
  caption?: string;
  document_id?: string;
  version_no?: number;
  kb_id?: string;
  media_id?: string;
}

export interface InboundChatResult {
  status: "success" | "error" | "ignored";
  reply_text?: string;
  reply_bubbles?: string[];
  action_buttons?: Array<{
    label: string;
    callback_data: string;
  }>;
  attachments?: OutboundChatAttachment[];
  error?: string;
}

export type ProcessInboundResponse = InboundChatResult;
