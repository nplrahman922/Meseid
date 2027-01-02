import type { Tx } from "../../../../../db/client";
import { compileSubPersonaPrompt } from "../helpers/sub-persona-prompt.compiler";
import {
  mapSubPersonaRow,
  type SubPersonaRecord,
  type UpdateSubPersonaInput,
} from "../sub-persona.types";

/**
 * Memperbarui profil, gaya bicara, mode KB, atau saklar override pada Sub-Persona.
 */
export async function updateSubPersonaAction(
  tx: Tx,
  ownerId: string,
  subPersonaId: string,
  input: UpdateSubPersonaInput
): Promise<SubPersonaRecord | null> {
  const [existingRow] = await tx<any[]>`
    SELECT *
    FROM sub_personas
    WHERE owner_id = ${ownerId}::uuid AND id = ${subPersonaId}::uuid
    LIMIT 1;
  `;
  if (!existingRow) return null;

  const existing = mapSubPersonaRow(existingRow);

  if (existing.parent_persona === "admin" && input.override_finance_mcp === true) {
    throw new Error(
      "Sub-persona di bawah Induk Admin Toko tidak diperbolehkan mengaktifkan akses Keuangan MCP."
    );
  }

  const nextName = input.name !== undefined ? input.name.trim() : existing.name;
  if (!nextName) {
    throw new Error("Nama sub-persona tidak boleh kosong.");
  }

  if (nextName.toLowerCase() !== existing.name.toLowerCase()) {
    const [dup] = await tx<{ id: string }[]>`
      SELECT id FROM sub_personas
      WHERE owner_id = ${ownerId}::uuid
        AND parent_persona = ${existing.parent_persona}
        AND LOWER(name) = LOWER(${nextName})
        AND id <> ${subPersonaId}::uuid
      LIMIT 1;
    `;
    if (dup) {
      throw new Error(`Sub-persona dengan nama "${nextName}" sudah ada di induk ini.`);
    }
  }

  const nextDescription =
    input.description !== undefined ? input.description?.trim() || null : existing.description;
  const nextBotName =
    input.bot_name_override !== undefined
      ? input.bot_name_override?.trim() || null
      : existing.bot_name_override;
  const nextStyles =
    input.speaking_styles !== undefined
      ? input.speaking_styles.map((s) => s.trim()).filter(Boolean)
      : existing.speaking_styles;
  const nextRules =
    input.custom_rules !== undefined
      ? input.custom_rules.map((r) => r.trim()).filter(Boolean)
      : existing.custom_rules;
  const nextLanguage =
    input.language_override !== undefined
      ? input.language_override?.trim() || null
      : existing.language_override;
  const nextKbMode = input.kb_inheritance_mode ?? existing.kb_inheritance_mode;
  const nextFinanceMcp =
    existing.parent_persona === "admin"
      ? false
      : input.override_finance_mcp !== undefined
      ? input.override_finance_mcp
      : existing.override_finance_mcp;

  const compiledPrompt = compileSubPersonaPrompt({
    name: nextName,
    parentPersona: existing.parent_persona,
    description: nextDescription,
    speakingStyles: nextStyles,
    customRules: nextRules,
    kbInheritanceMode: nextKbMode,
  });

  const [updated] = await tx<any[]>`
    UPDATE sub_personas
    SET name = ${nextName},
        description = ${nextDescription},
        bot_name_override = ${nextBotName},
        speaking_styles = ${JSON.stringify(nextStyles)}::text::jsonb,
        custom_rules = ${JSON.stringify(nextRules)}::text::jsonb,
        compiled_persona_prompt = ${compiledPrompt},
        language_override = ${nextLanguage},
        kb_inheritance_mode = ${nextKbMode},
        override_multi_bubble = ${
          input.override_multi_bubble !== undefined
            ? input.override_multi_bubble
            : existing.override_multi_bubble
        },
        override_operating_hours = ${
          input.override_operating_hours !== undefined
            ? input.override_operating_hours
            : existing.override_operating_hours
        },
        override_finance_mcp = ${nextFinanceMcp},
        override_booking = ${
          input.override_booking !== undefined ? input.override_booking : existing.override_booking
        },
        override_followup = ${
          input.override_followup !== undefined ? input.override_followup : existing.override_followup
        },
        override_moderation = ${
          input.override_moderation !== undefined
            ? input.override_moderation
            : existing.override_moderation
        },
        scope_mode = ${input.scope_mode ?? existing.scope_mode},
        is_active = ${input.is_active !== undefined ? input.is_active : existing.is_active},
        sort_order = ${input.sort_order !== undefined ? input.sort_order : existing.sort_order},
        updated_at = now()
    WHERE owner_id = ${ownerId}::uuid AND id = ${subPersonaId}::uuid
    RETURNING *;
  `;

  return updated ? mapSubPersonaRow(updated) : null;
}
