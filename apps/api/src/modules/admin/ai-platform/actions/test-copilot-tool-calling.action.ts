import type { Tx } from "../../../../db/client";
import { decryptBytes } from "../../../../lib/crypto";
import { executeChatCompletion } from "../../../../adapters/ai/client/gateway-client";
import type { AiProviderDriverType, AiProviderRuntimeConfig } from "../../../../adapters/ai/types";
import type { CopilotToolSandboxTestResult } from "../copilot-config.types";
import { getCopilotPlatformConfigAction } from "./get-copilot-platform-config.action";

const SANDBOX_TOOL_DEF = [
  {
    type: "function",
    function: {
      name: "kb_create_entry",
      description: "Membuat entri baru pada Knowledge Base bisnis milik owner yang sedang login.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Judul entri KB" },
          content: { type: "string", description: "Isi lengkap pengetahuan" },
          category: { type: "string", description: "Kategori entri seperti promo, faq, produk" },
        },
        required: ["title", "content"],
        additionalProperties: false,
      },
    },
  },
];

/**
 * Menguji apakah provider + model utama Copilot mendukung Tool Calling valid tanpa kebocoran owner_id.
 */
export async function testCopilotToolCallingAction(
  tx: Tx,
  override?: { primaryProviderId?: string | null; primaryModelId?: string | null }
): Promise<CopilotToolSandboxTestResult> {
  const cfg = await getCopilotPlatformConfigAction(tx);
  const providerId = override?.primaryProviderId ?? cfg.primaryProviderId;
  const modelId = (override?.primaryModelId ?? cfg.primaryModelId ?? "").trim();

  if (!providerId || !modelId) {
    throw new Error("Pilih Provider dan Model Utama Copilot terlebih dahulu sebelum melakukan uji sandbox.");
  }

  const [provRow] = await tx<any[]>`
    SELECT id, provider_code, driver_type, base_url, api_key_enc, extra_headers, is_active
    FROM ai_providers
    WHERE id = ${providerId}::uuid
    LIMIT 1;
  `;

  if (!provRow) {
    throw new Error("Provider AI utama Copilot tidak ditemukan di database.");
  }
  if (!provRow.is_active) {
    throw new Error("Provider AI utama Copilot sedang nonaktif.");
  }

  const apiKey = provRow.api_key_enc ? decryptBytes(provRow.api_key_enc) : null;
  const runtimeProvider: AiProviderRuntimeConfig = {
    providerCode: String(provRow.provider_code),
    driverType: provRow.driver_type as AiProviderDriverType,
    baseUrl: String(provRow.base_url || "").replace(/\/+$/, ""),
    apiKey,
    extraHeaders:
      typeof provRow.extra_headers === "object" && provRow.extra_headers !== null
        ? provRow.extra_headers
        : {},
  };

  const startedAt = Date.now();
  let result: CopilotToolSandboxTestResult;

  try {
    const aiRes = await executeChatCompletion({
      model: modelId,
      providerConfig: runtimeProvider,
      temperature: 0.1,
      max_tokens: 512,
      timeout_ms: 25000,
      tools: SANDBOX_TOOL_DEF,
      messages: [
        {
          role: "system",
          content:
            "Kamu adalah Meseid Copilot. Saat diminta menambah Knowledge Base, wajib panggil tool kb_create_entry dengan argumen JSON yang valid. Jangan pernah menambahkan field owner_id.",
        },
        {
          role: "user",
          content:
            "Tambahkan entri Knowledge Base berjudul 'Promo Akhir Pekan' dengan isi 'Diskon 20% setiap Sabtu dan Minggu'.",
        },
      ],
    });

    const latencyMs = Date.now() - startedAt;
    const firstCall = Array.isArray(aiRes.tool_calls) ? aiRes.tool_calls[0] : null;
    const fnName = firstCall?.function?.name ? String(firstCall.function.name) : null;
    const rawArgs = String(firstCall?.function?.arguments || "");

    if (fnName === "kb_create_entry") {
      let parsed: Record<string, any> = {};
      try {
        parsed = JSON.parse(rawArgs);
      } catch {
        parsed = {};
      }
      const leakedOwnerId = "owner_id" in parsed || "ownerId" in parsed;
      const validPayload = Boolean(parsed?.title && parsed?.content) && !leakedOwnerId;
      result = {
        status: validPayload ? "passed" : "failed",
        mode: "native_tool_call",
        latencyMs,
        modelUsed: modelId,
        toolNameDetected: fnName,
        leakedOwnerId,
        error: validPayload
          ? null
          : leakedOwnerId
          ? "Model menyertakan field owner_id yang dilarang."
          : "Argumen JSON tool kb_create_entry tidak lengkap.",
      };
    } else {
      result = {
        status: "failed",
        mode: "none",
        latencyMs,
        modelUsed: modelId,
        toolNameDetected: fnName,
        leakedOwnerId: false,
        error:
          "Model tidak mengembalikan native tool_calls. Pertimbangkan model yang mendukung function calling (seperti Gemini 2.5 Pro/Flash atau OpenAI-compatible tool models).",
      };
    }
  } catch (err: any) {
    result = {
      status: "failed",
      mode: "none",
      latencyMs: Date.now() - startedAt,
      modelUsed: modelId,
      toolNameDetected: null,
      leakedOwnerId: false,
      error: err?.message || "Uji sandbox Tool Calling gagal.",
    };
  }

  await tx`
    UPDATE copilot_platform_config
    SET last_tool_test_at = now(),
        last_tool_test_status = ${result.status},
        last_tool_test_latency_ms = ${result.latencyMs},
        last_tool_test_error = ${result.error}
    WHERE id = 1;
  `;

  return result;
}
