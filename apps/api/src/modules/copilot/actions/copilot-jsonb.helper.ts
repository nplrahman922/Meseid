import type { CopilotDiffPreview } from "../copilot.types";

/**
 * Menormalkan kolom JSONB PostgreSQL yang bisa datang sebagai objek sudah ter-parse
 * maupun string JSON mentah dari driver postgres.
 */
export function parseJsonb<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return (parsed ?? fallback) as T;
    } catch {
      return fallback;
    }
  }
  return value as T;
}

export function parseDiffPreview(
  value: unknown,
  fallbackDomain: string,
  fallbackOperation: string
): CopilotDiffPreview {
  const parsed = parseJsonb<Partial<CopilotDiffPreview> | null>(value, null);
  if (parsed && typeof parsed === "object" && Array.isArray(parsed.changes)) {
    return {
      domainLabel: String(parsed.domainLabel || fallbackDomain),
      operationLabel: String(parsed.operationLabel || fallbackOperation),
      riskLevel: parsed.riskLevel === "sensitive" ? "sensitive" : "standard",
      riskNotice: typeof parsed.riskNotice === "string" ? parsed.riskNotice : undefined,
      changes: parsed.changes,
    };
  }
  return {
    domainLabel: fallbackDomain,
    operationLabel: fallbackOperation,
    riskLevel: "standard",
    changes: [],
  };
}
