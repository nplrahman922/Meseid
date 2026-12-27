import type { CopilotDiffPreview } from '../copilot/copilot.types';

export type StudioTabId = 'chat' | 'mcp' | 'audit';

export type McpExecutionMode = 'direct_with_undo' | 'review_first';

export type McpAllowedDomain = 'kb' | 'persona' | 'jam-operasional' | 'kanal' | 'followup';

export type McpClientPreset = 'claude-code' | 'antigravity' | 'cursor';

export interface OwnerMcpTokenSummary {
	id: string;
	name: string;
	tokenPrefix: string;
	executionMode: McpExecutionMode;
	allowSensitiveActions: boolean;
	allowedDomains: McpAllowedDomain[];
	isActive: boolean;
	lastUsedAt: string | null;
	expiresAt: string | null;
	createdAt: string;
}

export interface CreateMcpTokenInput {
	name: string;
	executionMode: McpExecutionMode;
	allowSensitiveActions: boolean;
	allowedDomains: McpAllowedDomain[];
	expiresInDays: number | null;
}

export interface CreatedMcpTokenResult {
	token: OwnerMcpTokenSummary;
	plainToken: string;
}

export interface McpAuditProposalItem {
	id: string;
	threadId: string | null;
	messageId: string | null;
	source: 'copilot_ui' | 'studio_ui' | 'mcp_server';
	mcpTokenName: string | null;
	toolName: string;
	targetDomain: string;
	operationKind: 'create' | 'update' | 'delete';
	summaryTitle: string;
	diffPreview: CopilotDiffPreview;
	status: 'pending' | 'applied' | 'rejected' | 'reverted' | 'expired' | 'failed';
	errorMessage: string | null;
	expiresAt: string;
	appliedAt: string | null;
	revertedAt: string | null;
	createdAt: string;
}

export const ALL_MCP_DOMAIN_OPTIONS: Array<{
	id: McpAllowedDomain;
	label: string;
	shortLabel: string;
}> = [
	{ id: 'kb', label: 'Knowledge Base & FAQ', shortLabel: 'KB' },
	{ id: 'persona', label: 'Persona & Model AI', shortLabel: 'Persona' },
	{ id: 'jam-operasional', label: 'Jam Operasional & Libur', shortLabel: 'Jam Buka' },
	{ id: 'kanal', label: 'Moderasi & Akses WA', shortLabel: 'Moderasi & WA' },
	{ id: 'followup', label: 'Prospek & Follow-Up AI', shortLabel: 'Follow-Up' }
];
