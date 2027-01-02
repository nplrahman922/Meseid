import type { Tx } from "../../../db/client";
import {
  mapSubPersonaRow,
  type KbInheritanceMode,
  type ParentPersona,
  type SubPersonaRecord,
} from "../../owner/personalisasi/sub-personas/sub-persona.types";
import { compileSubPersonaPrompt } from "../../owner/personalisasi/sub-personas/helpers/sub-persona-prompt.compiler";

export interface RootBotConfigSlice {
  assistant_bot_name?: string | null;
  admin_bot_name?: string | null;
  assistant_persona_prompt?: string | null;
  admin_persona_prompt?: string | null;
  assistant_language?: string | null;
  admin_language?: string | null;
  multi_bubble_reply_enabled?: boolean | null;
  group_moderation_enabled?: boolean | null;
  booking_enabled?: boolean;
}

export interface EffectivePersonaConfig {
  parentPersona: ParentPersona;
  subPersonaId: string | null;
  subPersonaName: string | null;
  botName: string;
  customPersonaPrompt?: string;
  responseLanguage: string;
  kbInheritanceMode: KbInheritanceMode;
  multiBubbleReplyEnabled: boolean;
  operatingHoursEnabled: boolean;
  financeMcpEnabled: boolean;
  bookingEnabled: boolean;
  followupEnabled: boolean;
  moderationEnabled: boolean;
  scopeMode: "business_only" | "flexible_general";
}

/**
 * Fungsi murni (deterministic) untuk menggabungkan pengaturan Induk (bot_configs)
 * dengan override Sub-Persona sesuai aturan pewarisan & keamanan fail-closed.
 */
export function resolveEffectivePersonaConfig(params: {
  persona: ParentPersona;
  rootConfig?: RootBotConfigSlice | null;
  subPersona?: SubPersonaRecord | null;
}): EffectivePersonaConfig {
  const isAssistant = params.persona === "assistant";
  const cfg = params.rootConfig;
  const sub =
    params.subPersona &&
    params.subPersona.is_active &&
    params.subPersona.parent_persona === params.persona
      ? params.subPersona
      : null;

  const rootBotName = isAssistant
    ? cfg?.assistant_bot_name || "Asisten Bisnis"
    : cfg?.admin_bot_name || "Admin Toko";
  const rootPrompt = (
    isAssistant ? cfg?.assistant_persona_prompt : cfg?.admin_persona_prompt
  )?.trim();
  const rootLang =
    (isAssistant ? cfg?.assistant_language : cfg?.admin_language)?.trim() || "auto";
  const rootMultiBubble = cfg?.multi_bubble_reply_enabled !== false;
  const rootModeration = cfg?.group_moderation_enabled !== false;
  const rootBooking = Boolean(cfg?.booking_enabled);

  if (!sub) {
    return {
      parentPersona: params.persona,
      subPersonaId: null,
      subPersonaName: null,
      botName: rootBotName,
      customPersonaPrompt: rootPrompt || undefined,
      responseLanguage: rootLang,
      kbInheritanceMode: "inherit_plus_custom",
      multiBubbleReplyEnabled: rootMultiBubble,
      operatingHoursEnabled: !isAssistant,
      financeMcpEnabled: isAssistant,
      bookingEnabled: rootBooking,
      followupEnabled: !isAssistant,
      moderationEnabled: rootModeration,
      scopeMode: isAssistant ? "flexible_general" : "business_only",
    };
  }

  const subPrompt =
    sub.compiled_persona_prompt?.trim() ||
    compileSubPersonaPrompt({
      name: sub.name,
      parentPersona: sub.parent_persona,
      description: sub.description,
      speakingStyles: sub.speaking_styles,
      customRules: sub.custom_rules,
      kbInheritanceMode: sub.kb_inheritance_mode,
    });

  let mergedPrompt: string | undefined;
  if (sub.kb_inheritance_mode === "custom_only") {
    mergedPrompt = subPrompt || undefined;
  } else {
    mergedPrompt = [rootPrompt, subPrompt].filter(Boolean).join("\n\n") || undefined;
  }

  // Keamanan fail-closed:
  // - Admin Toko: Finance MCP SELALU false
  // - Owner sub-persona: default false kecuali diaktifkan eksplisit (override_finance_mcp === true)
  const financeMcpEnabled = isAssistant ? sub.override_finance_mcp === true : false;

  const operatingHoursEnabled =
    sub.override_operating_hours !== null
      ? sub.override_operating_hours
      : !isAssistant;

  const scopeMode: "business_only" | "flexible_general" =
    sub.scope_mode === "inherit"
      ? isAssistant
        ? "flexible_general"
        : "business_only"
      : sub.scope_mode;

  return {
    parentPersona: params.persona,
    subPersonaId: sub.id,
    subPersonaName: sub.name,
    botName: sub.bot_name_override?.trim() || rootBotName,
    customPersonaPrompt: mergedPrompt,
    responseLanguage: sub.language_override?.trim() || rootLang,
    kbInheritanceMode: sub.kb_inheritance_mode,
    multiBubbleReplyEnabled:
      sub.override_multi_bubble !== null ? sub.override_multi_bubble : rootMultiBubble,
    operatingHoursEnabled,
    financeMcpEnabled,
    bookingEnabled: sub.override_booking !== null ? sub.override_booking : rootBooking,
    followupEnabled: sub.override_followup !== null ? sub.override_followup : !isAssistant,
    moderationEnabled:
      sub.override_moderation !== null ? sub.override_moderation : rootModeration,
    scopeMode,
  };
}

/**
 * Memuat satu record Sub-Persona aktif dari DB (aman bila tabel belum dimigrasi di mock test).
 */
export async function loadSubPersonaById(
  tx: Tx,
  ownerId: string,
  subPersonaId?: string | null
): Promise<SubPersonaRecord | null> {
  if (!subPersonaId?.trim()) return null;

  const reg = await tx<{ exists: string | null }[]>`
    SELECT to_regclass('public.sub_personas')::text AS exists;
  `;
  if (!Array.isArray(reg) || !reg[0]?.exists) return null;

  const [row] = await tx<any[]>`
    SELECT *
    FROM sub_personas
    WHERE owner_id = ${ownerId}::uuid
      AND id = ${subPersonaId.trim()}::uuid
      AND is_active = true
    LIMIT 1;
  `;
  return row ? mapSubPersonaRow(row) : null;
}
