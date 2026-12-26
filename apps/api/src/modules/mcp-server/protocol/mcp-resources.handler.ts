import { withOwnerContext } from "../../../db/client";
import { listKnowledgeBase } from "../../owner/kb/actions/list-kb.action";
import { getPersonalisasi } from "../../owner/personalisasi/actions/get-personalisasi.action";
import { listModerationStrikesAction } from "../../owner/kanal/actions/list-moderation-strikes.action";
import { getKanalStatusAction } from "../../owner/kanal/actions/get-kanal-status.action";
import type { AuthenticatedMcpTokenContext, McpAllowedDomain } from "../mcp-server.types";

interface McpResourceDescriptor {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
  requiredDomain: McpAllowedDomain | null;
}

const RESOURCES: McpResourceDescriptor[] = [
  {
    uri: "meseid://business/overview",
    name: "Ringkasan Bisnis & Kanal Meseid",
    description: "Nama usaha, jenis usaha, zona waktu, dan status koneksi kanal WhatsApp/Telegram.",
    mimeType: "application/json",
    requiredDomain: null,
  },
  {
    uri: "meseid://kb/entries",
    name: "Daftar Knowledge Base",
    description: "Seluruh entri Knowledge Base aktif milik bisnis yang sedang login.",
    mimeType: "application/json",
    requiredDomain: "kb",
  },
  {
    uri: "meseid://persona/config",
    name: "Konfigurasi Persona & Model Bot",
    description: "Nama bot, gaya bicara, aturan khusus, bahasa, dan model AI aktif.",
    mimeType: "application/json",
    requiredDomain: "persona",
  },
  {
    uri: "meseid://moderation/config",
    name: "Konfigurasi Moderasi & Anti-Kata Kasar",
    description: "Status blocking kata kasar, mode deteksi, daftar banned_words, dan ringkasan strike.",
    mimeType: "application/json",
    requiredDomain: "kanal",
  },
];

export function listMcpResourcesForToken(auth: AuthenticatedMcpTokenContext) {
  return RESOURCES.filter(
    (r) => !r.requiredDomain || auth.allowedDomains.includes(r.requiredDomain)
  ).map(({ requiredDomain: _req, ...pub }) => pub);
}

export async function readMcpResourceForToken(
  auth: AuthenticatedMcpTokenContext,
  uri: string
): Promise<{ uri: string; mimeType: string; text: string }> {
  const desc = RESOURCES.find((r) => r.uri === uri);
  if (!desc) {
    throw new Error(`Resource '${uri}' tidak ditemukan.`);
  }
  if (desc.requiredDomain && !auth.allowedDomains.includes(desc.requiredDomain)) {
    throw new Error(`Token tidak memiliki izin membaca resource domain '${desc.requiredDomain}'.`);
  }

  const data = await withOwnerContext(auth.owner.id, auth.owner.userId, async (tx) => {
    if (uri === "meseid://business/overview") {
      const [kanal, cfg] = await Promise.all([
        getKanalStatusAction(tx, auth.owner.id),
        getPersonalisasi(tx, auth.owner.id),
      ]);
      return {
        businessName: auth.owner.businessName,
        businessType: auth.owner.businessType,
        timezone: auth.owner.timezone,
        channels: {
          whatsapp: kanal.whatsapp.status,
          telegram: kanal.telegram.status,
        },
        activeModels: {
          customerBot: cfg?.admin_model_id || cfg?.selected_model_id || null,
          assistantBot: cfg?.assistant_model_id || cfg?.selected_model_id || null,
        },
      };
    }

    if (uri === "meseid://kb/entries") {
      const entries = await listKnowledgeBase(tx, auth.owner.id);
      return { total: entries.length, entries };
    }

    if (uri === "meseid://persona/config") {
      const cfg = await getPersonalisasi(tx, auth.owner.id);
      return {
        adminBotName: cfg?.admin_bot_name || "Admin Toko",
        adminSpeakingStyles: cfg?.admin_speaking_styles || [],
        adminCustomRules: cfg?.admin_custom_rules || [],
        adminLanguage: cfg?.admin_language || "auto",
        assistantBotName: cfg?.assistant_bot_name || "Asisten Bisnis",
        multiBubbleReplyEnabled: cfg?.multi_bubble_reply_enabled ?? true,
      };
    }

    const [cfg, strikes] = await Promise.all([
      getPersonalisasi(tx, auth.owner.id),
      listModerationStrikesAction(tx, auth.owner.id),
    ]);
    return {
      groupModerationEnabled: cfg?.group_moderation_enabled ?? true,
      groupModerationMode: cfg?.group_moderation_mode || "smart_ai",
      bannedWords: cfg?.banned_words || [],
      strikesSummary: strikes.summary,
    };
  });

  return {
    uri,
    mimeType: "application/json",
    text: JSON.stringify(data, null, 2),
  };
}
