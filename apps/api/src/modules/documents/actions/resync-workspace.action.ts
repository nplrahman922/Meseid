import type { Tx } from "../../../db/client";
import {
  executeWorkspaceResyncAction,
  type WorkspaceResyncDeps,
  type WorkspaceResyncFullResult,
} from "../../finance/sync/workspace-resync.action";
import type { ResyncWorkspaceInput } from "../dokumen.types";

export type ResyncWorkspaceResult = WorkspaceResyncFullResult;
export type ResyncWorkspaceDeps = WorkspaceResyncDeps;

/**
 * Audit Pre-Flight & Self-Healing Workspace Template 01-05 (`verify` | `tab` | `full`).
 * Mendelegasikan eksekusi ke engine Fase 3 di `finance/sync/workspace-resync.action.ts`.
 */
export async function resyncWorkspaceAction(
  tx: Tx,
  ownerId: string,
  input: ResyncWorkspaceInput = {},
  deps: ResyncWorkspaceDeps = {}
): Promise<ResyncWorkspaceResult> {
  return executeWorkspaceResyncAction(tx, ownerId, input, deps);
}
