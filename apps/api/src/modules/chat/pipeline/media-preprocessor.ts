import { AudioTranscriber } from "../../../adapters/ai/audio/audio-transcriber";
import { withSystemContext } from "../../../db/client";
import { createModuleLogger } from "../../../logs";
import { recordAiUsageUsdAction } from "../../billing/actions/record-ai-usage-usd.action";
import { detectInboundFormat, extractInboundDocumentText } from "../../documents/parsers/inbound-file.parser";
import type { InboundMessageInput, ProcessInboundResponse } from "../chat.schema";
import { ChatPersister } from "./chat-persister";
import type { RuntimeModelPreset } from "./preset-resolver";

const mediaLogger = createModuleLogger("media-preprocessor");

export interface MediaPreprocessResult {
  rawUserMessage: string;
  earlyResponse?: ProcessInboundResponse;
}

/**
 * Memproses attachment audio (Voice Note) dan foto/nota sebelum masuk ke AI pipeline.
 * Menandai inbound_messages sebagai 'done' pada setiap early return agar status tidak tertahan.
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
              : `Halo kak! Terima kasih atas pesan suaranya. Pesan suara kakak telah kami teruskan ke admin toko kami untuk didengarkan langsung ya kak. 🙏`,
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
              : "Halo kak! Mohon maaf pesan suaranya belum terdengar jelas di sistem kami. Boleh dibantu ketik pesannya langsung ya kak? Terima kasih! 🙏",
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

    const docAtt = payload.attachments?.find((a) => {
      const fmt = detectInboundFormat(a.mime_type, a.file_name);
      return fmt === "pdf" || fmt === "docx" || fmt === "xlsx" || a.file_type === "document";
    });
    if (docAtt && docAtt.data_base64) {
      if (!isOwner) {
        await ChatPersister.markInboundDone(payload);
        return {
          rawUserMessage,
          earlyResponse: {
            status: "success",
            reply_text:
              "Halo kak! Terima kasih sudah mengirimkan dokumen. File yang kakak kirimkan sudah diteruskan ke admin toko untuk dicek langsung ya kak. 🙏",
          },
        };
      }

      if (isPro === false) {
        await ChatPersister.markInboundDone(payload);
        return {
          rawUserMessage,
          earlyResponse: {
            status: "success",
            reply_text:
              "Mohon maaf Bos, fitur membaca dan memproses dokumen PDF, Word, maupun Excel di chat tersedia khusus untuk akun Paket Pro. Silakan upgrade paket Anda di menu Langganan.",
          },
        };
      }

      try {
        const docBuf = Buffer.from(docAtt.data_base64, "base64");
        const docExtract = await extractInboundDocumentText({
          buffer: docBuf,
          mimeType: docAtt.mime_type,
          fileName: docAtt.file_name,
        });

        if (docExtract.ok && !docExtract.requiresVisionOcr && docExtract.extractedText) {
          const header = `[EKSTRAK DOKUMEN DETERMINISTIK (${docExtract.format.toUpperCase()}${docAtt.file_name ? ` — ${docAtt.file_name}` : ""})]:`;
          const snippet = docExtract.extractedText.slice(0, 12000);
          rawUserMessage = rawUserMessage ? `${rawUserMessage}\n\n${header}\n${snippet}` : `${header}\n${snippet}`;
        } else if (docExtract.requiresVisionOcr && !preset.supports_vision) {
          await ChatPersister.markInboundDone(payload);
          return {
            rawUserMessage,
            earlyResponse: {
              status: "success",
              reply_text: `Mohon maaf Bos, berkas PDF ini tampaknya hasil scan gambar tanpa teks dan model bot aktif (${preset.display_name}) belum mendukung Vision OCR. Silakan aktifkan model Pro ber-Vision di menu Persona Bot.`,
            },
          };
        }
      } catch (err: any) {
        mediaLogger.warn("Gagal mengekstrak lampiran dokumen masuk secara deterministik", {
          error: err?.message,
          mime: docAtt.mime_type,
          fileName: docAtt.file_name,
        });
      }
    }

    const photoAtt = payload.attachments?.find(
      (a) => a.file_type === "photo" || a.mime_type?.startsWith("image/")
    );
    if (photoAtt) {
      if (!isOwner) {
        await ChatPersister.markInboundDone(payload);
        return {
          rawUserMessage,
          earlyResponse: {
            status: "success",
            reply_text: `Halo kak! Terima kasih sudah mengirimkan gambar. Foto yang kakak kirimkan telah kami teruskan ke admin toko kami untuk dicek dan diverifikasi secara langsung. Tim kami akan segera merespons ya kak! 😊`,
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
