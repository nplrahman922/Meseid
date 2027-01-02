import type { Tx } from "../../../db/client";

export interface AccessGateSubPersonaOverrides {
  subPersonaId: string | null;
  bypassOperatingHours: boolean;
  overrideModeration: boolean | null;
}

/**
 * Memuat override ringan Sub-Persona untuk AccessGate (bypass jam operasional & moderasi)
 * secara aman bahkan jika tabel sub_personas belum tersedia pada lingkungan test lama.
 */
export async function loadAccessGateSubPersonaOverrides(
  tx: Tx,
  ownerId: string,
  channel: string,
  targetId: string
): Promise<AccessGateSubPersonaOverrides> {
  const reg = await tx<{ exists: string | null }[]>`
    SELECT to_regclass('public.sub_personas')::text AS exists;
  `;
  if (!Array.isArray(reg) || !reg[0]?.exists) {
    return { subPersonaId: null, bypassOperatingHours: false, overrideModeration: null };
  }

  const [row] = await tx<{
    sub_persona_id: string | null;
    override_operating_hours: boolean | null;
    override_moderation: boolean | null;
  }[]>`
    SELECT sp.id AS sub_persona_id, sp.override_operating_hours, sp.override_moderation
    FROM channel_access_rules car
    INNER JOIN sub_personas sp
      ON sp.id = car.sub_persona_id
     AND sp.owner_id = car.owner_id
     AND sp.is_active = true
    WHERE car.owner_id = ${ownerId}::uuid
      AND car.channel = ${channel}
      AND car.target_id = ${targetId}
    LIMIT 1;
  `;

  if (!row?.sub_persona_id) {
    return { subPersonaId: null, bypassOperatingHours: false, overrideModeration: null };
  }

  return {
    subPersonaId: row.sub_persona_id,
    bypassOperatingHours: row.override_operating_hours === false,
    overrideModeration:
      typeof row.override_moderation === "boolean" ? row.override_moderation : null,
  };
}
