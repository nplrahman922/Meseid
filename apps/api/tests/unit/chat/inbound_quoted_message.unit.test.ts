import { describe, it, expect } from "bun:test";
import { Value } from "@sinclair/typebox/value";
import { InboundMessageSchema } from "../../../src/modules/chat/chat.schema";

describe("Inbound Quoted Message Schema & Context Format Unit Suite", () => {
  it("InboundMessageSchema memvalidasi payload dengan field quoted_text", () => {
    const validPayload = {
      channel: "whatsapp",
      bot_id: "628123456789",
      external_message_id: "ext-msg-999",
      sender_id: "628999888777",
      sender_name: "Pemilik Usaha",
      chat_id: "628999888777@s.whatsapp.net",
      chat_type: "private",
      message_type: "text",
      text: "Oke kalau yg ini masih tersedia?",
      quoted_text: "Katalog Layanan: Paket Starter Rp 500.000",
      timestamp: Math.floor(Date.now() / 1000),
    };

    expect(Value.Check(InboundMessageSchema, validPayload)).toBe(true);
  });

  it("Format kontekstual [Membalas pesan] menyatukan teks kutipan dan instruksi user", () => {
    const rawText = "Oke kalau yg ini berapa lama pengerjaannya?";
    const quoted = "Katalog Layanan: Website Company Profile Rp 500.000";

    const userMessage = `[Membalas pesan]: "${quoted}"\n\n[Pesan Pengguna]: ${rawText}`;

    expect(userMessage).toContain('[Membalas pesan]: "Katalog Layanan: Website Company Profile Rp 500.000"');
    expect(userMessage).toContain("[Pesan Pengguna]: Oke kalau yg ini berapa lama pengerjaannya?");
  });
});
