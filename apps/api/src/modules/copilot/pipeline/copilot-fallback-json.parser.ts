export interface ParsedCopilotToolCall {
  id: string;
  name: string;
  args: Record<string, any>;
}

/**
 * Membersihkan argumen JSON tool dan memastikan field sensitif owner_id / user_id
 * selalu dibuang secara deterministik (defense-in-depth).
 */
export function sanitizeToolArguments(raw: unknown): Record<string, any> {
  let obj: Record<string, any> = {};
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        obj = parsed;
      }
    } catch {
      obj = {};
    }
  } else if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    obj = { ...(raw as Record<string, any>) };
  }

  delete obj.owner_id;
  delete obj.ownerId;
  delete obj.user_id;
  delete obj.userId;
  return obj;
}

/**
 * Mengekstrak native tool_calls dari respons OpenAI-compatible atau fallback JSON block bila perlu.
 */
export function extractCopilotToolCalls(
  nativeToolCalls?: any[],
  content?: string
): ParsedCopilotToolCall[] {
  if (Array.isArray(nativeToolCalls) && nativeToolCalls.length > 0) {
    return nativeToolCalls
      .filter((tc) => tc?.function?.name)
      .map((tc, idx) => ({
        id: String(tc.id || `call_${Date.now()}_${idx}`),
        name: String(tc.function.name).trim(),
        args: sanitizeToolArguments(tc.function.arguments),
      }));
  }

  if (typeof content === "string" && content.includes('"tool_call"')) {
    const match = content.match(/\{[\s\S]*"tool_call"[\s\S]*\}/);
    if (match) {
      try {
        const parsed = JSON.parse(match[0]);
        if (parsed?.tool_call?.name) {
          return [
            {
              id: `fallback_${Date.now()}`,
              name: String(parsed.tool_call.name).trim(),
              args: sanitizeToolArguments(parsed.tool_call.arguments),
            },
          ];
        }
      } catch {
        // ignore invalid fallback json
      }
    }
  }

  return [];
}
