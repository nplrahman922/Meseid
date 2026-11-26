import fs from "node:fs/promises";
import path from "node:path";
import type { Tx } from "../../../../db/client";
import { createModuleLogger } from "../../../../logs";
import { disconnectWhatsappSession, stopTelegramBot } from "../../../bot/bot.gateway.client";
import { resolveTelegramBotId } from "../../../bot/helpers/telegram-token.crypto";
import { getDocumentStorageRoot } from "../../../documents/storage/document-storage.adapter";
import { getKbMediaStorageRoot } from "../../kb/storage/kb-media-storage.helper";

const cleanupLogger = createModuleLogger("owner-erasure-cleanup");

export interface OwnerErasureCleanupTargets {
  businessName: string;
  whatsappSessionId: string;
  hasWhatsapp: boolean;
  telegramBotIds: string[];
}

/**
 * Mengambil metadata bisnis, sesi kanal, dan target bot sebelum record owner dihapus dari database.
 */
export async function collectOwnerErasureCleanupTargets(
  tx: Tx,
  ownerId: string
): Promise<OwnerErasureCleanupTargets> {
  const [ownerRow] = await tx<{ business_name: string }[]>`
    SELECT business_name FROM owners WHERE id = ${ownerId}::uuid LIMIT 1;
  `;

  const connections = await tx<{ channel: string; session_ref: string | null; external_account_id: string }[]>`
    SELECT channel, session_ref, external_account_id
    FROM channel_connections
    WHERE owner_id = ${ownerId}::uuid;
  `;

  const telegramBotIds: string[] = [];
  let hasWhatsapp = false;
  let whatsappSessionId = `owner_${ownerId.replace(/-/g, "_")}`;

  for (const conn of connections) {
    if (conn.channel === "whatsapp") {
      hasWhatsapp = true;
      if (conn.session_ref?.trim()) {
        whatsappSessionId = conn.session_ref.trim();
      }
    } else if (conn.channel === "telegram") {
      const botId = resolveTelegramBotId(conn);
      if (botId) telegramBotIds.push(botId);
    }
  }

  return {
    businessName: ownerRow?.business_name || "",
    whatsappSessionId,
    hasWhatsapp,
    telegramBotIds,
  };
}

/**
 * Memutuskan sesi bot aktif di gateway serta menghapus berkas media KB & dokumen lokal (best-effort).
 */
export async function cleanupOwnerExternalArtifacts(
  ownerId: string,
  targets: OwnerErasureCleanupTargets
): Promise<void> {
  if (targets.hasWhatsapp) {
    try {
      await disconnectWhatsappSession(targets.whatsappSessionId);
    } catch (err: any) {
      cleanupLogger.warn("Gagal memutus sesi WhatsApp saat penghapusan akun", {
        ownerId,
        error: err?.message,
      });
    }
  }

  for (const botId of targets.telegramBotIds) {
    try {
      await stopTelegramBot(botId);
    } catch (err: any) {
      cleanupLogger.warn("Gagal menghentikan bot Telegram saat penghapusan akun", {
        ownerId,
        botId,
        error: err?.message,
      });
    }
  }

  const dirsToRemove = [
    path.resolve(getKbMediaStorageRoot(), ownerId),
    path.resolve(getDocumentStorageRoot(), ownerId),
  ];

  for (const dir of dirsToRemove) {
    try {
      await fs.rm(dir, { recursive: true, force: true });
    } catch (err: any) {
      cleanupLogger.warn("Gagal menghapus direktori penyimpanan lokal tenant", {
        ownerId,
        dir,
        error: err?.message,
      });
    }
  }
}
