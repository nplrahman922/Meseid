import { createModuleLogger } from "../../../logs";
import { enqueueSystemLogToDb } from "../../../logs/db-log-sink";
import { extractInboundDocumentText } from "../../documents/parsers/inbound-file.parser";
import { wrapDocumentTextWithFence } from "../../chat/pipeline/document-prompt.fence";

const copilotFileLogger = createModuleLogger("copilot-attachment");

export interface CopilotAttachmentInput {
  fileName: string;
  mimeType?: string;
  dataBase64: string;
}

export interface ProcessedCopilotAttachment {
  displayLabel: string;
  safeFileName: string;
  fencedDocumentText?: string;
  imagePart?: {
    mimeType: "image/png" | "image/jpeg" | "image/webp";
    dataBase64: string;
  };
}

/**
 * Memproses lampiran berkas dari Copilot Web / Mesi Studio melalui validator keamanan 5-lapis
 * yang sama persis dengan jalur bot WhatsApp/Telegram.
 */
export async function processCopilotAttachment(params: {
  ownerId: string;
  attachment: CopilotAttachmentInput;
}): Promise<ProcessedCopilotAttachment> {
  const { ownerId, attachment } = params;
  const cleanB64 = (attachment.dataBase64 || "").replace(/^data:[^;]+;base64,/i, "").trim();
  if (!cleanB64) {
    throw new Error("Isi berkas lampiran kosong atau tidak valid.");
  }

  const buffer = Buffer.from(cleanB64, "base64");
  const result = await extractInboundDocumentText({
    buffer,
    fileName: attachment.fileName,
    mimeType: attachment.mimeType,
    accessMode: "assistant",
  });

  if (result.securityBlocked) {
    copilotFileLogger.warn("Lampiran Copilot diblokir oleh validasi keamanan", {
      ownerId,
      fileName: attachment.fileName,
      mimeType: attachment.mimeType,
      code: result.securityCode,
      reason: result.securityReason,
    });
    enqueueSystemLogToDb(
      "warn",
      "file-security",
      `Lampiran Copilot diblokir (${result.securityCode || "SECURITY_BLOCK"}): ${result.securityReason || "format berbahaya"}`,
      {
        code: "INBOUND_FILE_SECURITY_BLOCKED",
        ownerId,
        channel: "copilot_web",
        fileName: attachment.fileName,
        mimeType: attachment.mimeType,
        securityCode: result.securityCode,
      }
    );
    throw new Error(
      result.userRejectionMessage ||
        "Berkas ditolak oleh sistem keamanan Meseid karena format atau isinya berisiko."
    );
  }

  const safeName = result.safeFileName || attachment.fileName || "lampiran";

  if (result.format === "image" && result.detectedImageMime) {
    return {
      displayLabel: `[Lampiran Gambar: ${safeName}]`,
      safeFileName: safeName,
      imagePart: {
        mimeType: result.detectedImageMime,
        dataBase64: buffer.toString("base64"),
      },
    };
  }

  if (result.requiresVisionOcr) {
    throw new Error(
      `PDF '${safeName}' tampaknya hasil scan gambar tanpa teks. Silakan unggah tangkapan layar/gambar (PNG/JPG/WEBP) dari halaman tersebut agar bisa dibaca Mesi.`
    );
  }

  if (!result.ok || !result.extractedText) {
    throw new Error(
      result.userRejectionMessage ||
        result.warning ||
        `Berkas '${safeName}' tidak dapat dibaca.`
    );
  }

  return {
    displayLabel: `[Lampiran ${result.format.toUpperCase()}: ${safeName}]`,
    safeFileName: safeName,
    fencedDocumentText: wrapDocumentTextWithFence({
      extractedText: result.extractedText,
      format: result.format,
      fileName: safeName,
      accessMode: "assistant",
    }),
  };
}
