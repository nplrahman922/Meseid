import type { Tx } from "../../../../db/client";

export interface DiscoveredWhatsAppGroupInput {
  id: string;
  subject?: string | null;
}

export interface UpsertDiscoveredWhatsAppGroupsResult {
  synced_count: number;
  inserted_count: number;
  updated_count: number;
}

/**
 * Menyimpan daftar grup WhatsApp yang ditemukan ke channel_access_rules milik owner.
 * Grup baru otomatis dibuat berstatus 'disabled' (menunggu aktivasi owner di dashboard),
 * sedangkan grup yang sudah terdaftar tidak diubah status/perannya (hanya diperbarui namanya jika ada).
 */
export async function upsertDiscoveredWhatsAppGroupsAction(
  tx: Tx,
  ownerId: string,
  rawGroups: DiscoveredWhatsAppGroupInput[]
): Promise<UpsertDiscoveredWhatsAppGroupsResult> {
  const dedup = new Map<string, { id: string; subject: string }>();
  for (const item of rawGroups || []) {
    const cleanId = typeof item?.id === "string" ? item.id.trim() : "";
    if (!cleanId.endsWith("@g.us")) continue;
    const cleanSubject = typeof item?.subject === "string" ? item.subject.trim() : "";
    dedup.set(cleanId, { id: cleanId, subject: cleanSubject });
  }

  let insertedCount = 0;
  let updatedCount = 0;

  for (const group of dedup.values()) {
    const displayName = group.subject || group.id;
    const explicitSubject = group.subject || null;

    const [row] = await tx<{ is_new: boolean }[]>`
      INSERT INTO channel_access_rules (
        owner_id,
        channel,
        target_type,
        target_id,
        target_name,
        custom_label,
        status,
        persona_mode,
        trigger_mode,
        last_interaction_at
      )
      VALUES (
        ${ownerId}::uuid,
        'whatsapp',
        'group',
        ${group.id},
        ${displayName},
        'Grup Usaha/Komunitas',
        'disabled',
        'admin',
        'mention_or_reply',
        now()
      )
      ON CONFLICT (owner_id, channel, target_id) DO UPDATE
      SET target_name = COALESCE(NULLIF(${explicitSubject}, ''), channel_access_rules.target_name),
          updated_at = now()
      RETURNING (xmax = 0) AS is_new;
    `;

    if (row?.is_new) {
      insertedCount += 1;
    } else {
      updatedCount += 1;
    }
  }

  return {
    synced_count: dedup.size,
    inserted_count: insertedCount,
    updated_count: updatedCount,
  };
}
