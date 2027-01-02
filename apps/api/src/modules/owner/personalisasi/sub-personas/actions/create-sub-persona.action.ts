import type { Tx } from "../../../../../db/client";
import { compileSubPersonaPrompt } from "../helpers/sub-persona-prompt.compiler";
import { checkSubPersonaQuota } from "../helpers/sub-persona-quota.guard";
import {
  mapSubPersonaRow,
  type CreateSubPersonaInput,
  type SubPersonaSummaryDto,
} from "../sub-persona.types";

/**
 * Membuat cabang Sub-Persona baru di bawah Induk Owner ('assistant') atau Admin Toko ('admin').
 */
export async function createSubPersonaAction(
  tx: Tx,
  ownerId: string,
  input: CreateSubPersonaInput
): Promise<SubPersonaSummaryDto> {
  const cleanName = input.name.trim();
  if (!cleanName) {
    throw new Error("Nama sub-persona tidak boleh kosong.");
  }

  if (input.parent_persona === "admin" && input.override_finance_mcp === true) {
    throw new Error(
      "Sub-persona di bawah Induk Admin Toko tidak diperbolehkan mengaktifkan akses Keuangan MCP."
    );
  }

  const quota = await checkSubPersonaQuota(tx, ownerId, input.parent_persona);
  if (!quota.allowed) {
    throw new Error(quota.message || "Batas kuota sub-persona telah tercapai.");
  }

  const [dup] = await tx<{ id: string }[]>`
    SELECT id FROM sub_personas
    WHERE owner_id = ${ownerId}::uuid
      AND parent_persona = ${input.parent_persona}
      AND LOWER(name) = LOWER(${cleanName})
    LIMIT 1;
  `;
  if (dup) {
    throw new Error(`Sub-persona dengan nama "${cleanName}" sudah ada di induk ini.`);
  }

  const speakingStyles = (input.speaking_styles || []).map((s) => s.trim()).filter(Boolean);
  const customRules = (input.custom_rules || []).map((r) => r.trim()).filter(Boolean);
  const kbInheritanceMode = input.kb_inheritance_mode || "inherit_plus_custom";
  const scopeMode = input.scope_mode || "inherit";

  // Fail-closed: sub-persona baru di bawah Owner default Finance MCP = false sampai owner izinkan eksplisit
  const effectiveFinanceOverride =
    input.parent_persona === "admin"
      ? false
      : input.override_finance_mcp !== undefined
      ? input.override_finance_mcp
      : false;

  const compiledPrompt = compileSubPersonaPrompt({
    name: cleanName,
    parentPersona: input.parent_persona,
    description: input.description,
    speakingStyles,
    customRules,
    kbInheritanceMode,
  });

  const [row] = await tx<any[]>`
    INSERT INTO sub_personas (
      owner_id,
      parent_persona,
      parent_sub_persona_id,
      name,
      description,
      bot_name_override,
      speaking_styles,
      custom_rules,
      compiled_persona_prompt,
      language_override,
      kb_inheritance_mode,
      override_multi_bubble,
      override_operating_hours,
      override_finance_mcp,
      override_booking,
      override_followup,
      override_moderation,
      scope_mode,
      is_active,
      sort_order
    )
    VALUES (
      ${ownerId}::uuid,
      ${input.parent_persona},
      ${input.parent_sub_persona_id ? input.parent_sub_persona_id : null}::uuid,
      ${cleanName},
      ${input.description?.trim() || null},
      ${input.bot_name_override?.trim() || null},
      ${JSON.stringify(speakingStyles)}::text::jsonb,
      ${JSON.stringify(customRules)}::text::jsonb,
      ${compiledPrompt},
      ${input.language_override?.trim() || null},
      ${kbInheritanceMode},
      ${input.override_multi_bubble ?? null},
      ${input.override_operating_hours ?? null},
      ${effectiveFinanceOverride},
      ${input.override_booking ?? null},
      ${input.override_followup ?? null},
      ${input.override_moderation ?? null},
      ${scopeMode},
      ${input.is_active !== false},
      ${input.sort_order ?? 0}
    )
    RETURNING *;
  `;

  return {
    ...mapSubPersonaRow(row),
    kb_ids: [],
    sheet_source_ids: [],
    target_count: 0,
  };
}
