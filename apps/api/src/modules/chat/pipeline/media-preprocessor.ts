import { AudioTranscriber } from "../../../adapters/ai/audio/audio-transcriber";
import { createModuleLogger } from "../../../logs";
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
    initialText: string;
  }): Promise<MediaPreprocessResult> {
    const { payload, preset, isOwner } = params;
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

      const transcript = await AudioTranscriber.transcribeAudio({
        audioBase64: audioAtt.data_base64,
        mimeType: audioAtt.mime_type,
      });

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

      rawUserMessage = rawUserMessage ? `${rawUserMessage}\n${transcript}` : transcript;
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
        rawUserMessage = "Tolong periksa dan catat transaksi dari foto nota ini.";
      }
    }

    return { rawUserMessage };
  }
}
