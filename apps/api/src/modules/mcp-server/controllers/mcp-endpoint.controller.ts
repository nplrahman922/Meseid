import {
  authenticateMcpBearerToken,
  McpAuthError,
} from "../actions/authenticate-mcp-token.action";
import { handleMcpJsonRpcRequest } from "../protocol/mcp-jsonrpc.router";
import { MCP_PROTOCOL_VERSION, type JsonRpcRequest } from "../mcp-server.types";

/**
 * Controller publik untuk endpoint standar MCP Streamable HTTP (`POST /api/mcp`).
 * Mendukung request JSON-RPC 2.0 tunggal maupun batch dari Claude Code, Antigravity, & Cursor.
 */
export async function mcpStreamableHttpController({
  body,
  headers,
  set,
}: {
  body: unknown;
  headers: Record<string, string | undefined>;
  set: { status?: number | string; headers?: Record<string, string | number> };
}) {
  try {
    const authHeader = headers["authorization"] || headers["Authorization"];
    const auth = await authenticateMcpBearerToken(authHeader);

    if (set.headers) {
      set.headers["MCP-Protocol-Version"] = MCP_PROTOCOL_VERSION;
    }

    if (Array.isArray(body)) {
      if (body.length === 0 || body.length > 20) {
        set.status = 400;
        return {
          jsonrpc: "2.0",
          id: null,
          error: { code: -32600, message: "Batch JSON-RPC harus berisi 1 sampai 20 request." },
        };
      }
      const responses = [];
      for (const item of body as JsonRpcRequest[]) {
        const res = await handleMcpJsonRpcRequest(auth, item);
        if (res !== null) responses.push(res);
      }
      if (responses.length === 0) {
        set.status = 202;
        return "";
      }
      return responses;
    }

    const res = await handleMcpJsonRpcRequest(auth, body as JsonRpcRequest);
    if (res === null) {
      set.status = 202;
      return "";
    }
    return res;
  } catch (err: any) {
    if (err instanceof McpAuthError) {
      set.status = err.httpStatus;
      return {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: err.httpStatus === 401 ? -32001 : err.httpStatus === 429 ? -32029 : -32003,
          message: err.message,
          data: { code: err.code },
        },
      };
    }

    set.status = 500;
    return {
      jsonrpc: "2.0",
      id: null,
      error: {
        code: -32603,
        message: "Terjadi kesalahan internal pada Meseid MCP Server.",
      },
    };
  }
}
