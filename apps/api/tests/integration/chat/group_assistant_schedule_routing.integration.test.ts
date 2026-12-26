import { afterEach, describe, expect, it, spyOn } from "bun:test";
import * as dbClient from "../../../src/db/client";
import { resolveAssistantAccess } from "../../../src/modules/chat/pipeline/assistant-access.resolver";
import { MediaPreprocessor } from "../../../src/modules/chat/pipeline/media-preprocessor";
import { MemoryWindowReader } from "../../../src/modules/chat/pipeline/memory-window.reader";
import { ChatPersister } from "../../../src/modules/chat/pipeline/chat-persister";
import {
  buildScheduleOriginMetadata,
  extractScheduleOriginFromPayload,
  findScopedPendingScheduleAction,
  replaceScopedPendingScheduleAction,
} from "../../../src/modules/chat/pipeline/schedule-draft-scope.helper";
import * as conversationModel from "../../../src/modules/chat/conversation.model";
import { aiAdapter } from "../../../src/adapters/ai";

const spies: Array<{ mockRestore: () => void }> = [];

afterEach(() => {
  while (spies.length > 0) {
    spies.pop()?.mockRestore();
  }
});

describe("Fix #3 Opsi B: Hak Role Asisten, Media, Memori, & Isolasi Draf Grup", () => {
  it("TC-OPB-00: resolveAssistantAccess memisahkan hasAssistantAccess dan isVerifiedOwnerSender", () => {
    const memberInAssistantGroup = resolveAssistantAccess({
      persona: "assistant",
      isGroup: true,
      isVerifiedOwner: false,
    });
    expect(memberInAssistantGroup).toEqual({
      hasAssistantAccess: true,
      isVerifiedOwnerSender: false,
      isGroupAssistant: true,
    });

    const memberInAdminGroup = resolveAssistantAccess({
      persona: "admin",
      isGroup: true,
      isVerifiedOwner: false,
    });
    expect(memberInAdminGroup).toEqual({
      hasAssistantAccess: false,
      isVerifiedOwnerSender: false,
      isGroupAssistant: false,
    });
  });

  it("TC-OPB-01 & TC-OPB-14a: MediaPreprocessor mengizinkan foto non-nota saat assistant dan memblokir saat admin", async () => {
    const markSpy = spyOn(ChatPersister, "markInboundDone").mockResolvedValue(undefined);
    spies.push(markSpy);

    const presetVision: any = {
      display_name: "Gemini 2.5 Flash",
      supports_vision: true,
      supports_audio: true,
    };

    const photoMsg: any = {
      channel: "whatsapp",
      bot_id: "owner_test",
      external_message_id: "img-1",
      sender_id: "62855500011@s.whatsapp.net",
      sender_name: "Zharif Aziz",
      chat_id: "12036399999999@g.us",
      chat_type: "group",
      message_type: "image",
      attachments: [{ file_type: "photo", mime_type: "image/jpeg", data_base64: "AAAA" }],
    };

    const assistantRes = await MediaPreprocessor.preprocess({
      payload: photoMsg,
      preset: presetVision,
      isOwner: true,
      initialText: "",
    });
    expect(assistantRes.earlyResponse).toBeUndefined();
    expect(assistantRes.rawUserMessage).not.toBe("Tolong periksa dan catat transaksi dari foto nota ini.");
    expect(assistantRes.rawUserMessage).toContain("hanya catat sebagai transaksi pembukuan jika");

    const adminRes = await MediaPreprocessor.preprocess({
      payload: photoMsg,
      preset: presetVision,
      isOwner: false,
      initialText: "",
    });
    expect(adminRes.earlyResponse?.reply_text).toContain("telah kami teruskan ke admin toko kami");
  });

  it("TC-OPB-03: MemoryWindowReader menjaga label identitas aktual ([Zharif Aziz] vs [(Owner)])", async () => {
    const savedCalls: any[] = [];
    const sysSpy = spyOn(dbClient, "withSystemContext").mockImplementation(async (fn) => fn({} as any));
    const histSpy = spyOn(conversationModel, "getRecentConversationHistory").mockResolvedValue([]);
    const saveSpy = spyOn(conversationModel, "saveConversationMessage").mockImplementation(
      async (_tx, input) => {
        savedCalls.push(input);
        return {} as any;
      }
    );
    const distillSpy = spyOn(aiAdapter, "distillConversationContext").mockResolvedValue("");
    spies.push(sysSpy, histSpy, saveSpy, distillSpy);

    await MemoryWindowReader.processUserMemory(
      {
        channel: "whatsapp",
        bot_id: "owner_test",
        external_message_id: "msg-mem-1",
        sender_id: "62855500011@s.whatsapp.net",
        sender_name: "Zharif Aziz",
        chat_id: "12036399999999@g.us",
        chat_type: "group",
        message_type: "text",
        text: "Besok rapat sprint jam 10 pagi ya",
        timestamp: 1700000000,
      },
      "ce24e317-125f-46b5-9b19-2ebcd3b4827d",
      true,
      "assistant",
      "Besok rapat sprint jam 10 pagi ya",
      { isVerifiedOwnerSender: false }
    );

    expect(savedCalls[0]).toMatchObject({
      isOwner: false,
      persona: "assistant",
      content: "[Zharif Aziz]: Besok rapat sprint jam 10 pagi ya",
    });

    await MemoryWindowReader.processUserMemory(
      {
        channel: "whatsapp",
        bot_id: "owner_test",
        external_message_id: "msg-mem-2",
        sender_id: "6281385266775@s.whatsapp.net",
        sender_name: "Naufal",
        chat_id: "12036399999999@g.us",
        chat_type: "group",
        message_type: "text",
        text: "Oke lanjutkan",
        timestamp: 1700000005,
      },
      "ce24e317-125f-46b5-9b19-2ebcd3b4827d",
      true,
      "assistant",
      "Oke lanjutkan",
      { isVerifiedOwnerSender: true }
    );

    expect(savedCalls[1]).toMatchObject({
      isOwner: true,
      persona: "assistant",
      content: "[Naufal (Owner)]: Oke lanjutkan",
    });
  });

  it("TC-OPB-04, TC-OPB-05, TC-OPB-06: Draf pending_actions di grup terisolasi per (chat_id, sender_id) & terpisah dari DM", async () => {
    const store: any[] = [];
    const fakeTx: any = async (strings: TemplateStringsArray, ...vals: any[]) => {
      const sql = strings.join(" ? ").replace(/\s+/g, " ");
      if (sql.includes("UPDATE pending_actions")) {
        const targetType = vals[1];
        const targetChat = vals.length >= 4 ? vals[2] : undefined;
        const targetSender = vals.length >= 4 ? vals[3] : undefined;
        for (const row of store) {
          if (row.type === targetType && row.status === "pending") {
            if (targetChat && targetSender) {
              if (
                row.payload.origin_chat_type === "group" &&
                row.payload.origin_chat_id === targetChat &&
                row.payload.origin_sender_id === targetSender
              ) {
                row.status = "expired";
              }
            } else if ((row.payload.origin_chat_type || "private") !== "group") {
              row.status = "expired";
            }
          }
        }
        return [];
      }
      if (sql.includes("INSERT INTO pending_actions")) {
        store.push({
          id: `pa-${store.length + 1}`,
          type: vals[1],
          payload: typeof vals[2] === "string" ? JSON.parse(vals[2]) : vals[2],
          status: "pending",
          expires_at: new Date(Date.now() + 900_000),
        });
        return [];
      }
      if (sql.includes("SELECT id, type, payload, expires_at FROM pending_actions")) {
        if (vals.length === 3) {
          const [, chatId, senderId] = vals;
          return store
            .filter(
              (r) =>
                r.status === "pending" &&
                r.payload.origin_chat_type === "group" &&
                r.payload.origin_chat_id === chatId &&
                r.payload.origin_sender_id === senderId
            )
            .slice(-1);
        }
        return store
          .filter(
            (r) => r.status === "pending" && (r.payload.origin_chat_type || "private") !== "group"
          )
          .slice(-1);
      }
      return [];
    };

    const scopeA = { channel: "whatsapp" as const, chatId: "120363111@g.us", senderId: "628111", senderName: "Anggota A", isGroup: true };
    const scopeB = { channel: "whatsapp" as const, chatId: "120363111@g.us", senderId: "628222", senderName: "Anggota B", isGroup: true };
    const scopeDm = { channel: "whatsapp" as const, chatId: "628999", senderId: "628999", senderName: "Owner", isGroup: false };

    await replaceScopedPendingScheduleAction(fakeTx, {
      ownerId: "owner-1",
      type: "create_schedule",
      payload: { title: "Rapat Tim A" },
      scope: scopeA,
    });
    await replaceScopedPendingScheduleAction(fakeTx, {
      ownerId: "owner-1",
      type: "create_schedule",
      payload: { title: "Agenda Pribadi DM" },
      scope: scopeDm,
    });

    expect(await findScopedPendingScheduleAction(fakeTx, "owner-1", scopeB)).toBeNull();
    const foundByA = await findScopedPendingScheduleAction(fakeTx, "owner-1", scopeA);
    expect(foundByA?.payload.title).toBe("Rapat Tim A");
    expect(extractScheduleOriginFromPayload(foundByA?.payload)).toMatchObject({
      origin_channel: "whatsapp",
      origin_chat_id: "120363111@g.us",
      origin_chat_type: "group",
      created_by_sender_id: "628111",
      created_by_name: "Anggota A",
    });

    const foundInDm = await findScopedPendingScheduleAction(fakeTx, "owner-1", scopeDm);
    expect(foundInDm?.payload.title).toBe("Agenda Pribadi DM");
    expect(buildScheduleOriginMetadata(scopeDm).origin_chat_type).toBe("private");
  });
});
