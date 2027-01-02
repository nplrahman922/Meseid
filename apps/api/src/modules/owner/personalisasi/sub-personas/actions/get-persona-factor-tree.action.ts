import type { Tx } from "../../../../../db/client";
import { listAccessRulesAction } from "../../../kanal/actions/list-access-rules.action";
import { getOwnerSubscriptionTierAction } from "../../presets/actions/get-owner-subscription-tier.action";
import { assemblePersonaFactorTree } from "../helpers/factor-tree.assembler";
import {
  FREE_MAX_SUB_PERSONAS_PER_ROOT,
  PRO_MAX_SUB_PERSONAS_PER_ROOT,
  type FactorTreeTargetLeaf,
  type PersonaFactorTreeResponse,
} from "../sub-persona.types";
import { listSubPersonasAction } from "./list-sub-personas.action";

/**
 * Mengambil seluruh data Pohon Faktor (Bisnis -> 2 Induk Mutlak -> Sub-Persona -> Nomor/Grup).
 */
export async function getPersonaFactorTreeAction(
  tx: Tx,
  ownerId: string
): Promise<PersonaFactorTreeResponse> {
  const [
    ownerRows,
    botRows,
    tierInfo,
    subPersonas,
    accessData,
    kbCountRows,
    sheetCountRows,
  ] = await Promise.all([
    tx<{ business_name: string; business_type: string }[]>`
      SELECT business_name, business_type
      FROM owners
      WHERE id = ${ownerId}::uuid
      LIMIT 1;
    `,
    tx<{
      assistant_bot_name: string | null;
      assistant_language: string | null;
      admin_bot_name: string | null;
      admin_language: string | null;
    }[]>`
      SELECT assistant_bot_name, assistant_language, admin_bot_name, admin_language
      FROM bot_configs
      WHERE owner_id = ${ownerId}::uuid
      LIMIT 1;
    `,
    getOwnerSubscriptionTierAction(tx, ownerId),
    listSubPersonasAction(tx, ownerId),
    listAccessRulesAction(tx, ownerId),
    tx<{ total_root: number; public_root: number }[]>`
      SELECT
        COUNT(*)::int AS total_root,
        COUNT(*) FILTER (WHERE is_internal = false)::int AS public_root
      FROM knowledge_base
      WHERE owner_id = ${ownerId}::uuid
        AND COALESCE(visibility_scope, 'root') = 'root';
    `,
    tx<{ total_root: number; public_root: number }[]>`
      SELECT
        COUNT(*)::int AS total_root,
        COUNT(*) FILTER (WHERE is_internal = false)::int AS public_root
      FROM kb_sheet_sources
      WHERE owner_id = ${ownerId}::uuid
        AND is_active = true
        AND COALESCE(visibility_scope, 'root') = 'root';
    `,
  ]);

  const ownerRow = ownerRows[0];
  const botRow = botRows[0];
  const isPro = Boolean(tierInfo.is_pro);

  const targets: FactorTreeTargetLeaf[] = accessData.rules.map((r) => ({
    id: r.id,
    channel: r.channel,
    target_type: r.target_type,
    target_id: r.target_id,
    target_name: r.target_name,
    custom_label: r.custom_label,
    status: r.status,
    persona_mode: r.persona_mode,
    sub_persona_id: r.sub_persona_id ?? null,
    is_owner: Boolean(r.is_owner),
  }));

  return assemblePersonaFactorTree({
    businessName: ownerRow?.business_name || "Bisnis Saya",
    businessType: ownerRow?.business_type || "lainnya",
    tier: isPro ? "pro" : "free",
    perRootLimit: isPro ? PRO_MAX_SUB_PERSONAS_PER_ROOT : FREE_MAX_SUB_PERSONAS_PER_ROOT,
    assistantBotName: botRow?.assistant_bot_name || "Asisten Bisnis",
    assistantLanguage: botRow?.assistant_language || "auto",
    adminBotName: botRow?.admin_bot_name || "Admin Toko",
    adminLanguage: botRow?.admin_language || "auto",
    assistantRootKbCount: Number(kbCountRows[0]?.total_root ?? 0),
    assistantRootSheetCount: Number(sheetCountRows[0]?.total_root ?? 0),
    adminRootKbCount: Number(kbCountRows[0]?.public_root ?? 0),
    adminRootSheetCount: Number(sheetCountRows[0]?.public_root ?? 0),
    subPersonas,
    targets,
  });
}
