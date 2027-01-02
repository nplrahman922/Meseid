import type {
  FactorTreeRootBranch,
  FactorTreeSubPersonaNode,
  FactorTreeTargetLeaf,
  ParentPersona,
  PersonaFactorTreeResponse,
  SubPersonaSummaryDto,
} from "../sub-persona.types";

export interface AssembleFactorTreeInput {
  businessName: string;
  businessType: string;
  tier: "free" | "pro";
  perRootLimit: number;
  assistantBotName: string;
  assistantLanguage: string;
  adminBotName: string;
  adminLanguage: string;
  assistantRootKbCount: number;
  assistantRootSheetCount: number;
  adminRootKbCount: number;
  adminRootSheetCount: number;
  subPersonas: SubPersonaSummaryDto[];
  targets: FactorTreeTargetLeaf[];
}

function buildBranch(
  parentPersona: ParentPersona,
  meta: {
    label: string;
    botName: string;
    language: string;
    rootKbCount: number;
    rootSheetCount: number;
  },
  subPersonas: SubPersonaSummaryDto[],
  targets: FactorTreeTargetLeaf[]
): FactorTreeRootBranch {
  const branchSubs = subPersonas.filter((sp) => sp.parent_persona === parentPersona);
  const subIds = new Set(branchSubs.map((sp) => sp.id));
  const targetsBySub = new Map<string, FactorTreeTargetLeaf[]>();
  const directTargets: FactorTreeTargetLeaf[] = [];

  for (const target of targets) {
    if (target.sub_persona_id && subIds.has(target.sub_persona_id)) {
      const list = targetsBySub.get(target.sub_persona_id) || [];
      list.push(target);
      targetsBySub.set(target.sub_persona_id, list);
    } else if (!target.sub_persona_id && target.persona_mode === parentPersona) {
      directTargets.push(target);
    }
  }

  const nodes: FactorTreeSubPersonaNode[] = branchSubs.map((sp) => {
    const subTargets = targetsBySub.get(sp.id) || [];
    return {
      ...sp,
      target_count: subTargets.length,
      targets: subTargets,
    };
  });

  return {
    parent_persona: parentPersona,
    label: meta.label,
    bot_name: meta.botName,
    language: meta.language,
    root_kb_count: meta.rootKbCount,
    root_sheet_count: meta.rootSheetCount,
    sub_personas: nodes,
    direct_targets: directTargets,
  };
}

/**
 * Merakit struktur Pohon Faktor 2 Induk Mutlak (Owner & Admin Toko) -> Sub-Persona -> Nomor/Grup.
 */
export function assemblePersonaFactorTree(
  input: AssembleFactorTreeInput
): PersonaFactorTreeResponse {
  const assistant = buildBranch(
    "assistant",
    {
      label: "Owner (Asisten Bisnis)",
      botName: input.assistantBotName,
      language: input.assistantLanguage,
      rootKbCount: input.assistantRootKbCount,
      rootSheetCount: input.assistantRootSheetCount,
    },
    input.subPersonas,
    input.targets
  );

  const admin = buildBranch(
    "admin",
    {
      label: "Admin Toko (Publik)",
      botName: input.adminBotName,
      language: input.adminLanguage,
      rootKbCount: input.adminRootKbCount,
      rootSheetCount: input.adminRootSheetCount,
    },
    input.subPersonas,
    input.targets
  );

  return {
    business_name: input.businessName,
    business_type: input.businessType,
    tier: input.tier,
    quota: {
      per_root_limit: input.perRootLimit,
      assistant_used: assistant.sub_personas.length,
      admin_used: admin.sub_personas.length,
    },
    roots: {
      assistant,
      admin,
    },
  };
}
