import { withOwnerContext } from "../../../db/client";
import { createModuleLogger } from "../../../logs";
import { readKbMediaBinary } from "../../owner/kb/storage/kb-media-storage.helper";
import type { OutboundChatAttachment } from "../chat.schema";
import type { ChannelOwnerResolution } from "./owner-resolver";

const mediaLogger = createModuleLogger("kb-media-resolver");
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_KB_OUTBOUND_IMAGES = 3;

/**
 * Meresolusi `kb_media_ids` pilihan AI menjadi lampiran gambar terotorisasi per tenant (`owner_id`)
 * dan visibilitas `is_internal` sebelum dikirim ke WhatsApp / Telegram.
 */
export async function resolveKbMediaAttachments(params: {
  owner: ChannelOwnerResolution;
  isOwner: boolean;
  requestedKbIds?: unknown;
}): Promise<OutboundChatAttachment[]> {
  if (!Array.isArray(params.requestedKbIds) || params.requestedKbIds.length === 0) {
    return [];
  }

  const validIds = Array.from(
    new Set(
      params.requestedKbIds
        .filter((v): v is string => typeof v === "string")
        .map((v) => v.trim())
        .filter((v) => UUID_RE.test(v))
    )
  ).slice(0, MAX_KB_OUTBOUND_IMAGES);

  if (validIds.length === 0) {
    return [];
  }

  const rows = await withOwnerContext(params.owner.owner_id, params.owner.user_id, async (tx) => {
    return await tx<{
      id: string;
      kb_id: string;
      file_name: string;
      mime_type: string;
      storage_key: string;
      alt_description: string | null;
    }[]>`
      SELECT m.id, m.kb_id, m.file_name, m.mime_type, m.storage_key, m.alt_description
      FROM knowledge_base_media m
      JOIN knowledge_base k ON k.id = m.kb_id
      WHERE m.owner_id = ${params.owner.owner_id}::uuid
        AND k.owner_id = ${params.owner.owner_id}::uuid
        AND m.kb_id = ANY(${validIds}::uuid[])
        AND (${params.isOwner ? tx`true` : tx`k.is_internal = false`})
      ORDER BY m.sort_order ASC, m.created_at ASC
      LIMIT ${MAX_KB_OUTBOUND_IMAGES};
    `;
  });

  const attachments: OutboundChatAttachment[] = [];
  for (const row of rows) {
    try {
      const bytes = await readKbMediaBinary(params.owner.owner_id, row.storage_key);
      attachments.push({
        file_name: row.file_name,
        mime_type: row.mime_type,
        data_base64: Buffer.from(bytes).toString("base64"),
        kind: "image",
        ...(row.alt_description ? { caption: row.alt_description } : {}),
        kb_id: row.kb_id,
        media_id: row.id,
      });
    } catch (err: any) {
      mediaLogger.warn(`Gagal membaca file foto KB (${row.storage_key}): ${err.message}`, {
        ownerId: params.owner.owner_id,
        kbId: row.kb_id,
        mediaId: row.id,
      });
    }
  }
  return attachments;
}
