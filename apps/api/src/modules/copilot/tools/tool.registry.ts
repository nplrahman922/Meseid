import type { CopilotToolDefinition } from "./tool.types";
import { listKbTool } from "./kb/list-kb.tool";
import { listUnansweredKbTool } from "./kb/list-unanswered.tool";
import { createKbTool } from "./kb/create-kb.tool";
import { updateKbTool } from "./kb/update-kb.tool";
import { deleteKbTool } from "./kb/delete-kb.tool";
import { getPersonaTool } from "./persona/get-persona.tool";
import { updatePersonaTool } from "./persona/update-persona.tool";
import { getOperatingHoursTool } from "./operating-hours/get-operating-hours.tool";
import { updateOperatingHoursTool } from "./operating-hours/update-operating-hours.tool";
import { getModerationTool } from "./moderation/get-moderation.tool";
import { updateModerationTool } from "./moderation/update-moderation.tool";
import { resetModerationStrikeTool } from "./moderation/reset-moderation-strike.tool";
import { getKanalAccessOverviewTool } from "./kanal/get-access-overview.tool";
import { upsertKanalAccessRuleTool } from "./kanal/upsert-access-rule.tool";
import { updateGroupWelcomeTool } from "./kanal/update-group-welcome.tool";
import { updateGlobalAccessTool } from "./kanal/update-global-access.tool";
import { listAvailableBotModelsTool } from "./ai-model/list-available-models.tool";
import { updateBotModelTool } from "./ai-model/update-bot-model.tool";
import { listFollowupLeadsTool } from "./followup/list-followup-leads.tool";
import { getFollowupConfigTool } from "./followup/get-followup-config.tool";
import { updateFollowupConfigTool } from "./followup/update-followup-config.tool";
import { approveFollowupLeadTool } from "./followup/approve-followup-lead.tool";
import { dismissFollowupLeadTool } from "./followup/dismiss-followup-lead.tool";
import { subPersonaListTool } from "./sub-personas/sub-persona-list.tool";
import { subPersonaCreateTool } from "./sub-personas/sub-persona-create.tool";
import { subPersonaUpdateTool } from "./sub-personas/sub-persona-update.tool";
import { subPersonaAssignTargetsTool } from "./sub-personas/sub-persona-assign-targets.tool";
import { subPersonaSyncKbTool } from "./sub-personas/sub-persona-sync-kb.tool";

const ALL_COPILOT_TOOLS: CopilotToolDefinition[] = [
  listKbTool,
  listUnansweredKbTool,
  createKbTool,
  updateKbTool,
  deleteKbTool,
  getPersonaTool,
  updatePersonaTool,
  getOperatingHoursTool,
  updateOperatingHoursTool,
  getModerationTool,
  updateModerationTool,
  resetModerationStrikeTool,
  getKanalAccessOverviewTool,
  upsertKanalAccessRuleTool,
  updateGroupWelcomeTool,
  updateGlobalAccessTool,
  listAvailableBotModelsTool,
  updateBotModelTool,
  listFollowupLeadsTool,
  getFollowupConfigTool,
  updateFollowupConfigTool,
  approveFollowupLeadTool,
  dismissFollowupLeadTool,
  subPersonaListTool,
  subPersonaCreateTool,
  subPersonaUpdateTool,
  subPersonaAssignTargetsTool,
  subPersonaSyncKbTool,
];

const TOOL_MAP = new Map<string, CopilotToolDefinition>(
  ALL_COPILOT_TOOLS.map((tool) => [tool.name, tool])
);

export function getCopilotToolByName(name: string): CopilotToolDefinition | null {
  return TOOL_MAP.get(name) || null;
}

export function listCopilotTools(): CopilotToolDefinition[] {
  return ALL_COPILOT_TOOLS;
}

export function buildOpenAiToolsPayload(): Array<{
  type: "function";
  function: { name: string; description: string; parameters: Record<string, any> };
}> {
  return ALL_COPILOT_TOOLS.map((tool) => ({
    type: "function",
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    },
  }));
}
