import { withOwnerContext } from "../../../db/client";
import { publishOwnerRealtimeEvent } from "../../realtime";
import { getCopilotToolByName } from "../../copilot/tools/tool.registry";
import { sanitizeToolArguments } from "../../copilot/pipeline/copilot-fallback-json.parser";
import type { AuthenticatedMcpTokenContext } from "../mcp-server.types";

export interface ExecuteMcpToolResult {
  isError?: boolean;
  payload: Record<string, any>;
}

/**
 * Mengeksekusi 1 tool internal Meseid dari request MCP Server (Claude Code / Antigravity / Cursor)
 * dengan isolasi PostgreSQL RLS, enforcement scope domain, dan Opsi A (Direct Apply + Undo vs Review Dulu).
 */
export async function executeMcpToolAction(
  auth: AuthenticatedMcpTokenContext,
  toolName: string,
  rawArgs: Record<string, any> | undefined
): Promise<ExecuteMcpToolResult> {
  const tool = getCopilotToolByName(toolName);
  if (!tool) {
    return {
      isError: true,
      payload: {
        error: "TOOL_NOT_FOUND",
        message: `Tool '${toolName}' tidak tersedia di Meseid MCP Server (atau termasuk aksi krusial terlarang).`,
      },
    };
  }

  if (!auth.allowedDomains.includes(tool.targetDomain as any)) {
    return {
      isError: true,
      payload: {
        error: "DOMAIN_FORBIDDEN",
        message: `Token MCP '${auth.tokenName}' tidak memiliki izin untuk domain '${tool.targetDomain}'.`,
      },
    };
  }

  // Selalu bersihkan parameter tenant berbahaya (owner_id / user_id) dari input LLM eksternal
  const cleanArgs = sanitizeToolArguments(rawArgs || {});

  try {
    return await withOwnerContext(auth.owner.id, auth.owner.userId, async (tx) => {
      const runtimeCtx = {
        ownerId: auth.owner.id,
        userId: auth.owner.userId,
        businessName: auth.owner.businessName,
        businessType: auth.owner.businessType,
        timezone: auth.owner.timezone,
        tx,
      };

      if (tool.tier === "read" && tool.executeRead) {
        const res = await tool.executeRead(runtimeCtx, cleanArgs);
        return {
          payload: {
            ok: true,
            mode: "read",
            summary: res.summary,
            data: res.data,
          },
        };
      }

      if (tool.tier === "write" && tool.stageMutation && tool.applyMutation) {
        const staged = await tool.stageMutation(runtimeCtx, cleanArgs);
        const isSensitive = staged.diffPreview.riskLevel === "sensitive";
        const mustReview =
          auth.executionMode === "review_first" ||
          (isSensitive && !auth.allowSensitiveActions);

        const expiresAt = new Date(Date.now() + 60 * 60_000).toISOString();

        if (mustReview) {
          const [proposalRow] = await tx<any[]>`
            INSERT INTO copilot_action_proposals (
              thread_id, message_id, owner_id, source, mcp_token_id, mcp_token_name,
              tool_name, target_domain, operation_kind, summary_title,
              diff_preview_json, args_json, before_snapshot_json, status, expires_at
            )
            VALUES (
              NULL, NULL, ${auth.owner.id}::uuid, 'mcp_server',
              ${auth.tokenId}::uuid, ${auth.tokenName},
              ${tool.name}, ${staged.targetDomain}, ${staged.operationKind}, ${staged.summaryTitle},
              ${JSON.stringify(staged.diffPreview)}::jsonb,
              ${JSON.stringify(staged.sanitizedArgs)}::jsonb,
              ${staged.beforeSnapshot ? JSON.stringify(staged.beforeSnapshot) : null}::jsonb,
              'pending', ${expiresAt}::timestamptz
            )
            RETURNING id;
          `;

          publishOwnerRealtimeEvent(
            auth.owner.id,
            [staged.targetDomain, "beranda"],
            "mcp_proposal_pending",
            { immediate: true }
          );

          return {
            payload: {
              ok: true,
              mode: "review_first",
              status: "pending_approval",
              proposalId: String(proposalRow.id),
              reason: isSensitive
                ? "Aksi sensitif (Level 2) memerlukan persetujuan manual di tab Riwayat & Undo pada Mesi Studio."
                : "Token dikonfigurasi dalam mode Review Dulu.",
              summaryTitle: staged.summaryTitle,
              diffPreview: staged.diffPreview,
              reviewUrl: "https://meseid.enbee.my.id/studio?tab=audit",
            },
          };
        }

        // Opsi A Default: Direct Apply + Catat Audit/Undo Snapshot + Live SSE!
        const applied = await tool.applyMutation(
          runtimeCtx,
          staged.sanitizedArgs,
          staged.beforeSnapshot
        );

        const [auditRow] = await tx<any[]>`
          INSERT INTO copilot_action_proposals (
            thread_id, message_id, owner_id, source, mcp_token_id, mcp_token_name,
            tool_name, target_domain, operation_kind, summary_title,
            diff_preview_json, args_json, before_snapshot_json, after_snapshot_json,
            status, expires_at, applied_at
          )
          VALUES (
            NULL, NULL, ${auth.owner.id}::uuid, 'mcp_server',
            ${auth.tokenId}::uuid, ${auth.tokenName},
            ${tool.name}, ${staged.targetDomain}, ${staged.operationKind}, ${staged.summaryTitle},
            ${JSON.stringify(staged.diffPreview)}::jsonb,
            ${JSON.stringify(staged.sanitizedArgs)}::jsonb,
            ${staged.beforeSnapshot ? JSON.stringify(staged.beforeSnapshot) : null}::jsonb,
            ${applied.afterSnapshot ? JSON.stringify(applied.afterSnapshot) : null}::jsonb,
            'applied', ${expiresAt}::timestamptz, now()
          )
          RETURNING id;
        `;

        publishOwnerRealtimeEvent(
          auth.owner.id,
          [staged.targetDomain, "beranda"],
          "mcp_tool_applied",
          { immediate: true }
        );

        return {
          payload: {
            ok: true,
            mode: "direct_with_undo",
            status: "applied",
            proposalId: String(auditRow.id),
            summaryTitle: staged.summaryTitle,
            detailMessage: applied.detailMessage,
            diffPreview: staged.diffPreview,
            undoNote:
              "Perubahan langsung diterapkan dan tercatat di tab Riwayat & Undo pada Mesi Studio (dapat di-Undo 1 klik).",
          },
        };
      }

      return {
        isError: true,
        payload: { error: "TOOL_UNSUPPORTED", message: `Tool '${toolName}' tidak dapat dijalankan.` },
      };
    });
  } catch (err: any) {
    return {
      isError: true,
      payload: {
        error: "TOOL_EXECUTION_FAILED",
        message: err?.message || "Gagal mengeksekusi tool Meseid.",
      },
    };
  }
}
