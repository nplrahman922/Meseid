import { listCopilotTools } from "../../copilot/tools/tool.registry";
import {
  MCP_PROTOCOL_VERSION,
  type AuthenticatedMcpTokenContext,
  type JsonRpcRequest,
  type JsonRpcResponse,
} from "../mcp-server.types";
import { executeMcpToolAction } from "../actions/execute-mcp-tool.action";
import {
  listMcpResourcesForToken,
  readMcpResourceForToken,
} from "./mcp-resources.handler";

function ok(id: string | number | null, result: any): JsonRpcResponse {
  return { jsonrpc: "2.0", id, result };
}

function err(id: string | number | null, code: number, message: string, data?: any): JsonRpcResponse {
  return { jsonrpc: "2.0", id, error: { code, message, ...(data ? { data } : {}) } };
}

/**
 * Router murni JSON-RPC 2.0 untuk protokol MCP Streamable HTTP (2025-03-26).
 * Mengembalikan `null` untuk JSON-RPC notification (tanpa id) agar HTTP controller mengembalikan 202 Accepted.
 */
export async function handleMcpJsonRpcRequest(
  auth: AuthenticatedMcpTokenContext,
  req: JsonRpcRequest
): Promise<JsonRpcResponse | null> {
  if (!req || req.jsonrpc !== "2.0" || typeof req.method !== "string") {
    return err(null, -32600, "Invalid JSON-RPC 2.0 request.");
  }

  const isNotification = req.id === undefined;
  const id = req.id ?? null;

  if (req.method === "notifications/initialized" || req.method === "notifications/cancelled") {
    return isNotification ? null : ok(id, {});
  }

  if (req.method === "ping") {
    return ok(id, { status: "ok", server: "meseid-mcp-server" });
  }

  if (req.method === "initialize") {
    return ok(id, {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: {
        tools: { listChanged: false },
        resources: { subscribe: false, listChanged: false },
      },
      serverInfo: {
        name: "meseid-mcp-server",
        version: process.env.APP_VERSION || "v1.1.0",
      },
      instructions:
        `Terhubung ke akun bisnis '${auth.owner.businessName}' (terisolasi RLS, mode token: ${auth.executionMode}). ` +
        "Selalu panggil tool baca terlebih dahulu sebelum mengubah KB, Persona, Jam Operasional, Moderasi, atau Akses Kanal. " +
        "Aksi krusial (hapus akun, putus WA/Telegram, billing) tidak tersedia demi keamanan.",
    });
  }

  if (req.method === "tools/list") {
    const allowedSet = new Set<string>(auth.allowedDomains);
    const tools = listCopilotTools()
      .filter((t) => allowedSet.has(t.targetDomain))
      .map((t) => ({
        name: t.name,
        description: t.description,
        inputSchema: t.parameters,
      }));
    return ok(id, { tools });
  }

  if (req.method === "tools/call") {
    const toolName = String(req.params?.name || "").trim();
    const args =
      req.params?.arguments && typeof req.params.arguments === "object"
        ? req.params.arguments
        : {};

    if (!toolName) {
      return err(id, -32602, "Parameter 'name' wajib diisi pada tools/call.");
    }

    const res = await executeMcpToolAction(auth, toolName, args);
    return ok(id, {
      isError: Boolean(res.isError),
      content: [
        {
          type: "text",
          text: JSON.stringify(res.payload, null, 2),
        },
      ],
    });
  }

  if (req.method === "resources/list") {
    return ok(id, { resources: listMcpResourcesForToken(auth) });
  }

  if (req.method === "resources/read") {
    const uri = String(req.params?.uri || "").trim();
    if (!uri) {
      return err(id, -32602, "Parameter 'uri' wajib diisi pada resources/read.");
    }
    try {
      const resource = await readMcpResourceForToken(auth, uri);
      return ok(id, { contents: [resource] });
    } catch (e: any) {
      return err(id, -32002, e?.message || "Gagal membaca resource MCP.");
    }
  }

  return err(id, -32601, `Method MCP '${req.method}' tidak didukung.`);
}
