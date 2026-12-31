import fs from "node:fs";
import path from "node:path";
import type { AiMessage } from "../../../adapters/ai/types";
import type { AuthenticatedOwner } from "../../../middleware/auth";
import type { CopilotMessageRecord } from "../copilot.types";

let cachedSystemPrompt: string | null = null;

function loadSystemPromptTemplate(): string {
  if (cachedSystemPrompt) return cachedSystemPrompt;
  const promptPath = path.join(
    __dirname,
    "../../../adapters/ai/prompts/templates/owner-copilot.system.md"
  );
  cachedSystemPrompt = fs.readFileSync(promptPath, "utf-8").trim();
  return cachedSystemPrompt;
}

/**
 * Membangun array pesan konteks (system prompt + metadata bisnis + tab aktif + riwayat 16 pesan terakhir).
 */
export function buildCopilotChatMessages(params: {
  owner: AuthenticatedOwner;
  activeTab?: string | null;
  history: CopilotMessageRecord[];
  latestUserMessage: string;
  latestImageAttachment?: {
    mimeType: "image/png" | "image/jpeg" | "image/webp";
    dataBase64: string;
  };
}): AiMessage[] {
  const basePrompt = loadSystemPromptTemplate();
  const tabLabel = params.activeTab ? String(params.activeTab).trim() : "beranda";
  const nowIso = new Date().toISOString();

  const contextBlock = [
    basePrompt,
    "",
    "## Konteks Sesi Owner Saat Ini",
    `- Nama Usaha: ${params.owner.businessName}`,
    `- Jenis Usaha: ${params.owner.businessType}`,
    `- Zona Waktu: ${params.owner.timezone || "Asia/Jakarta"}`,
    `- Halaman Dashboard Aktif: ${tabLabel}`,
    `- Waktu Server (UTC): ${nowIso}`,
  ].join("\n");

  const messages: AiMessage[] = [{ role: "system", content: contextBlock }];

  const recent = params.history.slice(-16);

  for (const m of recent) {
    if (m.role !== "user" && m.role !== "assistant") continue;
    if (!m.content.trim()) continue;
    messages.push({ role: m.role, content: m.content });
  }

  if (params.latestImageAttachment) {
    messages.push({
      role: "user",
      content: [
        { type: "text", text: params.latestUserMessage.trim() },
        {
          type: "image_url",
          image_url: {
            url: `data:${params.latestImageAttachment.mimeType};base64,${params.latestImageAttachment.dataBase64}`,
          },
        },
      ],
    });
  } else {
    messages.push({ role: "user", content: params.latestUserMessage.trim() });
  }
  return messages;
}
