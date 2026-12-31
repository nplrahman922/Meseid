import { AudioTranscriber } from "../../../adapters/ai/audio/audio-transcriber";
import { withSystemContext } from "../../../db/client";
import { createModuleLogger } from "../../../logs";
import { enqueueSystemLogToDb } from "../../../logs/db-log-sink";
import { recordAiUsageUsdAction } from "../../billing/actions/record-ai-usage-usd.action";
import { extractInboundDocumentText } from "../../documents/parsers/inbound-file.parser";
import { inspectFileNameAndMime } from "../../documents/security/file-security.policy";
import { inspectMagicBytes } from "../../documents/security/magic-bytes.inspector";
import type { InboundMessageInput, ProcessInboundResponse } from "../chat.schema";
import { ChatPersister } from "./chat-persister";
import { wrapDocumentTextWithFence } from "./document-prompt.fence";
import type { RuntimeModelPreset } from "./preset-resolver";

const mediaLogger = createModuleLogger("media-preprocessor");

export interface MediaPreprocessResult {
  rawUserMessage: string;
  earlyResponse?: ProcessInboundResponse;
}

function logSecurityFileBlock(params: {
  ownerId?: string;
  channel: string;
  senderId: string;
  fileName?: string;
  mimeType?: string;
  code?: string;
  reason?: string;
}) {
  mediaLogger.warn("Lampiran berkas diblokir oleh validasi keamanan 5-lapis", params);
  enqueueSystemLogToDb(
    "warn",
    "file-security",
    `Lampiran diblokir (${params.code || "SECURITY_BLOCK"}): ${params.reason || "format berbahaya"}`,
    {
      code: "INBOUND_FILE_SECURITY_BLOCKED",
      ownerId: params.ownerId,
      channel: params.channel,
      senderId: params.senderId,
      fileName: params.fileName,
      mimeType: params.mimeType,
      securityCode: params.code,
    }
  );
}

/**
 * Memproses attachment audio (Voice Note), dokumen multi-format aman, dan foto/nota
 * sebelum masuk ke AI pipeline. Menandai inbound_messages 'done' pada setiap early return.
 */
export class MediaPreprocessor {
  static async preprocess(params: {
    payload: InboundMessageInput;
    preset: RuntimeModelPreset;
    isOwner: boolean;
    isPro?: boolean;
    ownerId?: string;
    requestId?: string;
    initialText: string;
    preTranscribedAudioText?: string;
  }): Promise<MediaPreprocessResult> {
    const { payload, preset, isOwner, isPro, ownerId, requestId } = params;
    let rawUserMessage = params.initialText;

    // 1. Audio / Voice Note
    const audioAtt = payload.attachments?.find(
      (a) => a.file_type === "audio" || a.mime_type?.startsWith("audio/")
    );
    if (audioAtt && audioAtt.data_base64) {
      if (!preset.supports_audio) {
        await ChatPersister.markInboundDone(payload);
        return {
          rawUserMessage,
          earlyResponse: {
            status: "success",
            reply_text: isOwner
              ? `Mohon maaf Bos, model bot yang saat ini aktif (${preset.display_name}) belum mendukung pemrosesan pesan suara / Voice Note. Silakan aktifkan model Pro (seperti Gemini 2.5 Flash atau GPT-4o) pada menu Pengaturan Persona Bot.`
              : `Halo kak! Terima kasih atas pesan suaranya. Pesan suara kakak telah kami teruskan ke admin toko kami untuk didengarkan langsung ya kak.`,
          },
        };
      }

      const transcript =
        params.preTranscribedAudioText?.trim() ||
        (await AudioTranscriber.transcribeAudio({
          audioBase64: audioAtt.data_base64,
          mimeType: audioAtt.mime_type,
        }));

      if (!transcript) {
        mediaLogger.warn("Transkripsi audio menghasilkan teks kosong", {
          channel: payload.channel,
          senderId: payload.sender_id,
        });
        await ChatPersister.markInboundDone(payload);
        return {
          rawUserMessage,
          earlyResponse: {
            status: "success",
            reply_text: isOwner
              ? "Mohon maaf, pesan suara belum terdengar jelas atau gagal diproses oleh sistem. Silakan kirimkan ulang pesan suara Anda atau ketik dalam bentuk pesan teks ya."
              : "Halo kak! Mohon maaf pesan suaranya belum terdengar jelas di sistem kami. Boleh dibantu ketik pesannya langsung ya kak? Terima kasih!",
          },
        };
      }

      if (!params.preTranscribedAudioText && ownerId) {
        const approxMinutes = Math.max(0.08, (audioAtt.data_base64.length * 0.75) / 960000);
        const estCostUsd = Math.round(approxMinutes * 0.006 * 1e6) / 1e6;
        await withSystemContext((tx) =>
          recordAiUsageUsdAction(tx, {
            ownerId,
            requestId: `${requestId || payload.external_message_id || Date.now()}:audio`,
            model: "openai/gpt-4o-transcribe",
            feature: "audio",
            providerCostUsd: estCostUsd,
          })
        ).catch(() => {});
      }

      rawUserMessage = rawUserMessage ? `${rawUserMessage}\n${transcript}` : transcript;
    }

    // 2. Dokumen Multi-Format Aman (Semua dokumen khusus Pro; Admin Toko akses terbatas read-only)
    const docAtt = payload.attachments?.find(
      (a) =>
        a.file_type === "document" ||
        (a.file_type !== "photo" &&
          a.file_type !== "audio" &&
          !a.mime_type?.startsWith("image/") &&
          !a.mime_type?.startsWith("audio/"))
    );
    if (docAtt) {
      // Cek keamanan nama/MIME sejak dini agar file berbahaya selalu diblokir & dicatat
      const earlyNameCheck = inspectFileNameAndMime(docAtt.file_name, docAtt.mime_type);
      if (!earlyNameCheck.ok && earlyNameCheck.isSecurityBlock) {
        logSecurityFileBlock({
          ownerId,
          channel: payload.channel,
          senderId: payload.sender_id,
          fileName: docAtt.file_name,
          mimeType: docAtt.mime_type,
          code: earlyNameCheck.code,
          reason: earlyNameCheck.reason,
        });
        await ChatPersister.markInboundDone(payload);
        return {
          rawUserMessage,
          earlyResponse: {
            status: "success",
            reply_text: isOwner
              ? `Berkas '${earlyNameCheck.safeFileName}' ditolak oleh sistem keamanan Meseid karena format skrip, executable, macro, atau arsip terkompresi tidak diizinkan.`
              : "Mohon maaf kak, berkas tersebut tidak dapat diproses oleh sistem keamanan kami. Silakan kirim dokumen dalam format aman seperti PDF atau teks (TXT/CSV) ya kak.",
          },
        };
      }

      // Aturan Paket: semua dokumen khusus Paket Pro
      if (isPro === false) {
        await ChatPersister.markInboundDone(payload);
        return {
          rawUserMessage,
          earlyResponse: {
            status: "success",
            reply_text: isOwner
              ? "Mohon maaf Bos, fitur membaca dan memproses dokumen (PDF, Word, Excel, PowerPoint, CSV, TXT, MD, JSON) di chat tersedia khusus untuk akun Paket Pro. Silakan upgrade paket Anda di menu Langganan."
              : "Halo kak! Terima kasih sudah mengirimkan dokumen. File yang kakak kirimkan sudah diteruskan ke admin toko untuk dicek langsung ya kak.",
          },
        };
      }

      if (!docAtt.data_base64) {
        await ChatPersister.markInboundDone(payload);
        return {
          rawUserMessage,
          earlyResponse: {
            status: "success",
            reply_text: isOwner
              ? "Mohon maaf Bos, isi berkas gagal diunduh atau berukuran terlalu besar (maksimal 10 MB). Silakan kirim ulang berkas yang lebih ringkas."
              : "Halo kak! Terima kasih sudah mengirimkan berkas. File kakak akan dicek langsung oleh admin toko ya kak.",
          },
        };
      }

      const accessMode = isOwner ? "assistant" : "admin_restricted";
      const docBuf = Buffer.from(docAtt.data_base64, "base64");
      const docExtract = await extractInboundDocumentText({
        buffer: docBuf,
        mimeType: docAtt.mime_type,
        fileName: docAtt.file_name,
        accessMode,
      });

      if (docExtract.securityBlocked) {
        logSecurityFileBlock({
          ownerId,
          channel: payload.channel,
          senderId: payload.sender_id,
          fileName: docAtt.file_name,
          mimeType: docAtt.mime_type,
          code: docExtract.securityCode,
          reason: docExtract.securityReason,
        });
        await ChatPersister.markInboundDone(payload);
        return {
          rawUserMessage,
          earlyResponse: {
            status: "success",
            reply_text: isOwner
              ? docExtract.userRejectionMessage ||
                "Berkas ditolak oleh sistem keamanan Meseid karena terindikasi tidak aman."
              : "Mohon maaf kak, berkas tersebut tidak lolos pemeriksaan keamanan kami dan tidak dapat diproses otomatis.",
          },
        };
      }

      if (docExtract.format === "image" && docExtract.detectedImageMime) {
        // Gambar PNG/JPG/WEBP valid yang dikirim sebagai document -> alihkan ke jalur Vision foto
        docAtt.file_type = "photo";
        docAtt.mime_type = docExtract.detectedImageMime;
      } else if (docExtract.ok && !docExtract.requiresVisionOcr && docExtract.extractedText) {
        const fencedBlock = wrapDocumentTextWithFence({
          extractedText: docExtract.extractedText,
          format: docExtract.format,
          fileName: docExtract.safeFileName || docAtt.file_name,
          accessMode,
        });
        const defaultPrompt = isOwner
          ? "Tolong baca dan ringkas isi dokumen lampiran berikut, lalu bantu sesuai konteks."
          : "Pelanggan mengirimkan lampiran dokumen berikut. Tolong baca isinya dan jawab pertanyaan pelanggan secara ramah berdasarkan Knowledge Base toko.";
        rawUserMessage = rawUserMessage
          ? `${rawUserMessage}\n\n${fencedBlock}`
          : `${defaultPrompt}\n\n${fencedBlock}`;
      } else if (docExtract.requiresVisionOcr) {
        await ChatPersister.markInboundDone(payload);
        return {
          rawUserMessage,
          earlyResponse: {
            status: "success",
            reply_text: isOwner
              ? `Berkas PDF '${docExtract.safeFileName || docAtt.file_name || "lampiran.pdf"}' tampaknya hasil scan gambar tanpa teks. Silakan kirim tangkapan layar/foto halamannya agar bisa dibaca oleh Vision OCR${!preset.supports_vision ? ` (aktifkan juga model Pro ber-Vision di menu Persona Bot, saat ini aktif: ${preset.display_name})` : ""}.`
              : "Halo kak! Terima kasih sudah mengirimkan PDF tersebut. Karena berkas berupa gambar hasil scan, dokumen sudah diteruskan ke admin toko untuk dicek langsung ya kak.",
          },
        };
      } else {
        await ChatPersister.markInboundDone(payload);
        return {
          rawUserMessage,
          earlyResponse: {
            status: "success",
            reply_text:
              docExtract.userRejectionMessage ||
              (isOwner
                ? `Mohon maaf Bos, berkas '${docAtt.file_name || "lampiran"}' tidak dapat dibaca (${docExtract.warning || "format belum didukung"}).`
                : "Halo kak! Terima kasih sudah mengirimkan berkas. File kakak sudah diteruskan ke admin toko untuk dicek langsung ya kak."),
          },
        };
      }
    }

    // 3. Foto / Gambar (PNG/JPEG/WEBP saja — SVG dan spoofing diblokir)
    const photoAtt = payload.attachments?.find(
      (a) => a.file_type === "photo" || a.mime_type?.startsWith("image/")
    );
    if (photoAtt) {
      const photoNameCheck = inspectFileNameAndMime(
        photoAtt.file_name || "foto.jpg",
        photoAtt.mime_type
      );
      if (!photoNameCheck.ok && photoNameCheck.isSecurityBlock) {
        logSecurityFileBlock({
          ownerId,
          channel: payload.channel,
          senderId: payload.sender_id,
          fileName: photoAtt.file_name,
          mimeType: photoAtt.mime_type,
          code: photoNameCheck.code,
          reason: photoNameCheck.reason,
        });
        await ChatPersister.markInboundDone(payload);
        return {
          rawUserMessage,
          earlyResponse: {
            status: "success",
            reply_text:
              "Mohon maaf, format gambar vektor/aktif (seperti SVG) diblokir demi keamanan. Gunakan gambar PNG, JPG, atau WEBP.",
          },
        };
      }

      if (photoAtt.data_base64) {
        const photoMagic = inspectMagicBytes(Buffer.from(photoAtt.data_base64, "base64"), "image");
        if (!photoMagic.ok) {
          logSecurityFileBlock({
            ownerId,
            channel: payload.channel,
            senderId: payload.sender_id,
            fileName: photoAtt.file_name,
            mimeType: photoAtt.mime_type,
            code: photoMagic.code,
            reason: photoMagic.reason,
          });
          await ChatPersister.markInboundDone(payload);
          return {
            rawUserMessage,
            earlyResponse: {
              status: "success",
              reply_text:
                "Mohon maaf, isi berkas gambar tidak lolos verifikasi keamanan (bukan gambar PNG/JPG/WEBP asli).",
            },
          };
        }
      }

      if (!isOwner) {
        await ChatPersister.markInboundDone(payload);
        return {
          rawUserMessage,
          earlyResponse: {
            status: "success",
            reply_text: `Halo kak! Terima kasih sudah mengirimkan gambar. Foto yang kakak kirimkan telah kami teruskan ke admin toko kami untuk dicek dan diverifikasi secara langsung. Tim kami akan segera merespons ya kak!`,
          },
        };
      }

      if (!preset.supports_vision) {
        await ChatPersister.markInboundDone(payload);
        return {
          rawUserMessage,
          earlyResponse: {
            status: "success",
            reply_text: `Mohon maaf Bos, model bot yang saat ini aktif (${preset.display_name}) adalah model teks standar tanpa fitur OCR pembaca foto. Silakan aktifkan model Pro (seperti Gemini 2.5 Flash atau GPT-4o) di menu Persona Bot untuk membaca nota secara otomatis.`,
          },
        };
      }

      if (!rawUserMessage) {
        rawUserMessage =
          "Tolong periksa gambar ini dengan cermat. Jelaskan atau bantu sesuai konteks gambar; hanya catat sebagai transaksi pembukuan jika gambar tersebut benar-benar bukti transaksi, struk, atau nota.";
      }
    }

    return { rawUserMessage };
  }
}
