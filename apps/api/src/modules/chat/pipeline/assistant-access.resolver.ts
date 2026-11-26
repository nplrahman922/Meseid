/**
 * Memisahkan hak kapabilitas Asisten (`hasAssistantAccess`) dari verifikasi identitas
 * nomor Owner utama (`isVerifiedOwnerSender`) sesuai Opsi B (Full Parity di chat/grup mode assistant).
 */
export interface AssistantAccessResolution {
  hasAssistantAccess: boolean;
  isVerifiedOwnerSender: boolean;
  isGroupAssistant: boolean;
}

export function resolveAssistantAccess(params: {
  persona: "assistant" | "admin";
  isGroup: boolean;
  isVerifiedOwner?: boolean;
}): AssistantAccessResolution {
  const hasAssistantAccess = params.persona === "assistant";
  const isVerifiedOwnerSender = Boolean(params.isVerifiedOwner);
  return {
    hasAssistantAccess,
    isVerifiedOwnerSender,
    isGroupAssistant: Boolean(params.isGroup && hasAssistantAccess),
  };
}
