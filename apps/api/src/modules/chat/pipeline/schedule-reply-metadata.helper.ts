export interface PersistInboundMetadataOptions {
  isOwner?: boolean;
  persona?: "assistant" | "admin";
  summary?: string;
  intent?: string;
  sentiment?: string;
}

export interface ResolvedPersistMetadata {
  isOwner: boolean;
  persona: "assistant" | "admin";
  summary: string;
  intent: string;
  sentiment: string;
}

/**
 * Menentukan metadata persistensi pesan dan chat_logs untuk jalur respons deterministik
 * (seperti ScheduleOrchestrator vs balasan di luar jam operasional).
 */
export function resolveInboundPersistMetadata(
  options?: PersistInboundMetadataOptions
): ResolvedPersistMetadata {
  const isOwner = Boolean(options?.isOwner);
  const persona: "assistant" | "admin" =
    options?.persona ?? (isOwner ? "assistant" : "admin");

  return {
    isOwner,
    persona,
    summary: options?.summary || "Balasan otomatis di luar jam operasional",
    intent: options?.intent || "out_of_hours",
    sentiment: options?.sentiment || "neutral",
  };
}
