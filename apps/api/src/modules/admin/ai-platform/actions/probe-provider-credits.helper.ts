export type ProviderCreditStatus =
  | "live_balance"
  | "free_tier"
  | "quota_only"
  | "console_only"
  | "error";

export interface ProviderCreditProbeResult {
  creditStatus: ProviderCreditStatus;
  balanceUsd: number | null;
  totalCreditsUsd: number | null;
  totalUsedUsd: number | null;
  currency: string;
  isFreeTier: boolean;
  freeDailyUsed: number | null;
  freeDailyLimit: number | null;
  freeDailyRemaining: number | null;
  quotaHint: string | null;
  note: string;
  consoleUrl: string | null;
}

function toNum(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function detectProviderVendor(
  providerCode: string,
  driverType: string,
  baseUrl: string
): "vercel" | "openrouter" | "deepseek" | "huggingface" | "alibaba_qwen" | "groq" | "gemini" | "other" {
  const code = (providerCode || "").toLowerCase();
  const driver = (driverType || "").toLowerCase();
  const url = (baseUrl || "").toLowerCase();

  if (driver === "vercel_gateway" || url.includes("ai-gateway.vercel.sh")) return "vercel";
  if (driver === "openrouter" || url.includes("openrouter.ai") || code.includes("openrouter")) return "openrouter";
  if (url.includes("deepseek.com") || code.includes("deepseek")) return "deepseek";
  if (driver === "huggingface" || url.includes("huggingface.co") || code.includes("hugging")) return "huggingface";
  if (
    url.includes("dashscope") ||
    url.includes("aliyuncs.com") ||
    code.includes("qwen") ||
    code.includes("alibaba") ||
    code.includes("dashscope")
  ) {
    return "alibaba_qwen";
  }
  if (driver === "groq" || url.includes("groq.com") || code.includes("groq")) return "groq";
  if (driver === "google_gemini" || url.includes("generativelanguage.googleapis.com") || code.includes("gemini")) {
    return "gemini";
  }
  return "other";
}

export async function probeProviderLiveCredits(params: {
  providerCode: string;
  driverType: string;
  baseUrl: string;
  apiKey: string;
}): Promise<ProviderCreditProbeResult> {
  const vendor = detectProviderVendor(params.providerCode, params.driverType, params.baseUrl);
  const key = (params.apiKey || "").trim();

  if (!key) {
    return {
      creditStatus: "error",
      balanceUsd: null,
      totalCreditsUsd: null,
      totalUsedUsd: null,
      currency: "USD",
      isFreeTier: false,
      freeDailyUsed: null,
      freeDailyLimit: null,
      freeDailyRemaining: null,
      quotaHint: null,
      note: "API key belum dikonfigurasi.",
      consoleUrl: null,
    };
  }

  try {
    if (vendor === "vercel") {
      const res = await fetch("https://ai-gateway.vercel.sh/v1/credits", {
        headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) {
        return {
          creditStatus: "error",
          balanceUsd: null,
          totalCreditsUsd: null,
          totalUsedUsd: null,
          currency: "USD",
          isFreeTier: false,
          freeDailyUsed: null,
          freeDailyLimit: null,
          freeDailyRemaining: null,
          quotaHint: null,
          note: `Vercel AI Gateway /v1/credits mengembalikan HTTP ${res.status}.`,
          consoleUrl: "https://vercel.com/dashboard",
        };
      }
      const json: any = await res.json();
      const balanceUsd = toNum(json?.balance);
      const totalUsedUsd = toNum(json?.total_used);
      const totalCreditsUsd =
        balanceUsd !== null && totalUsedUsd !== null
          ? Number((balanceUsd + totalUsedUsd).toFixed(6))
          : null;

      return {
        creditStatus: balanceUsd !== null && balanceUsd <= 0 ? "free_tier" : "live_balance",
        balanceUsd,
        totalCreditsUsd,
        totalUsedUsd,
        currency: "USD",
        isFreeTier: balanceUsd !== null && balanceUsd <= 0,
        freeDailyUsed: null,
        freeDailyLimit: null,
        freeDailyRemaining: null,
        quotaHint: null,
        note: "Saldo kredit live dari Vercel AI Gateway (/v1/credits).",
        consoleUrl: "https://vercel.com/dashboard",
      };
    }

    if (vendor === "openrouter") {
      const [credRes, keyRes] = await Promise.all([
        fetch("https://openrouter.ai/api/v1/credits", {
          headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
          signal: AbortSignal.timeout(6000),
        }).catch(() => null),
        fetch("https://openrouter.ai/api/v1/key", {
          headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
          signal: AbortSignal.timeout(6000),
        }).catch(() => null),
      ]);

      const credJson: any = credRes && credRes.ok ? await credRes.json().catch(() => null) : null;
      const keyJson: any = keyRes && keyRes.ok ? await keyRes.json().catch(() => null) : null;
      const cData = credJson?.data || {};
      const kData = keyJson?.data || {};

      const totalCreditsUsd = toNum(cData.total_credits);
      const totalUsedUsd = toNum(cData.total_usage) ?? toNum(kData.usage);
      const balanceUsd =
        totalCreditsUsd !== null && totalUsedUsd !== null
          ? Number(Math.max(0, totalCreditsUsd - totalUsedUsd).toFixed(6))
          : toNum(kData.limit_remaining);
      const isFreeTier = Boolean(kData.is_free_tier) || (totalCreditsUsd !== null && totalCreditsUsd <= 0);
      const dailyFree = kData.free_model_daily_requests || {};

      return {
        creditStatus: isFreeTier && (balanceUsd ?? 0) <= 0 ? "free_tier" : "live_balance",
        balanceUsd: balanceUsd ?? 0,
        totalCreditsUsd,
        totalUsedUsd,
        currency: "USD",
        isFreeTier,
        freeDailyUsed: toNum(dailyFree.used),
        freeDailyLimit: toNum(dailyFree.limit),
        freeDailyRemaining: toNum(dailyFree.remaining),
        quotaHint:
          toNum(dailyFree.limit) !== null
            ? `Model gratis: ${toNum(dailyFree.remaining) ?? 0}/${toNum(dailyFree.limit)} req tersisa hari ini`
            : null,
        note: isFreeTier
          ? "Akun OpenRouter Free Tier ($0 kredit berbayar)."
          : "Saldo kredit live dari OpenRouter (/api/v1/credits).",
        consoleUrl: "https://openrouter.ai/settings/credits",
      };
    }

    if (vendor === "deepseek") {
      const res = await fetch("https://api.deepseek.com/user/balance", {
        headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        const json: any = await res.json();
        const infos: any[] = Array.isArray(json?.balance_infos) ? json.balance_infos : [];
        const usd = infos.find((b) => String(b?.currency).toUpperCase() === "USD") || infos[0];
        const balance = toNum(usd?.total_balance);
        return {
          creditStatus: balance !== null && balance <= 0 ? "free_tier" : "live_balance",
          balanceUsd: balance,
          totalCreditsUsd: balance,
          totalUsedUsd: null,
          currency: String(usd?.currency || "USD").toUpperCase(),
          isFreeTier: balance !== null && balance <= 0,
          freeDailyUsed: null,
          freeDailyLimit: null,
          freeDailyRemaining: null,
          quotaHint: null,
          note: "Saldo live dari DeepSeek (/user/balance).",
          consoleUrl: "https://platform.deepseek.com/top_up",
        };
      }
    }

    if (vendor === "huggingface") {
      const res = await fetch("https://huggingface.co/api/settings/billing/credits", {
        headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        const json: any = await res.json();
        const balanceUsd = toNum(json?.balanceUsd);
        return {
          creditStatus: balanceUsd !== null && balanceUsd <= 0 ? "free_tier" : "live_balance",
          balanceUsd,
          totalCreditsUsd: balanceUsd,
          totalUsedUsd: null,
          currency: "USD",
          isFreeTier: balanceUsd !== null && balanceUsd <= 0,
          freeDailyUsed: null,
          freeDailyLimit: null,
          freeDailyRemaining: null,
          quotaHint: json?.billingMode ? `Mode: ${json.billingMode}` : null,
          note: "Saldo live dari Hugging Face Billing Credits.",
          consoleUrl: "https://huggingface.co/settings/billing",
        };
      }
      return {
        creditStatus: "console_only",
        balanceUsd: null,
        totalCreditsUsd: null,
        totalUsedUsd: null,
        currency: "USD",
        isFreeTier: true,
        freeDailyUsed: null,
        freeDailyLimit: null,
        freeDailyRemaining: null,
        quotaHint: null,
        note: "Token Hugging Face tidak memiliki izin read-billing — cek saldo di HF Settings.",
        consoleUrl: "https://huggingface.co/settings/billing",
      };
    }

    if (vendor === "alibaba_qwen") {
      let origin = "https://dashscope-intl.aliyuncs.com";
      try {
        origin = new URL(params.baseUrl).origin;
      } catch {
        // default intl
      }
      const quotaRes = await fetch(`${origin}/api/v1/quotas`, {
        headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
        signal: AbortSignal.timeout(6000),
      }).catch(() => null);

      let quotaHint: string | null = null;
      if (quotaRes && quotaRes.ok) {
        const qJson: any = await quotaRes.json().catch(() => null);
        const list = Array.isArray(qJson?.data) ? qJson.data : Array.isArray(qJson?.quotas) ? qJson.quotas : [];
        if (list.length > 0) {
          quotaHint = `${list.length} entri kuota model DashScope terbaca`;
        }
      }

      return {
        creditStatus: quotaHint ? "quota_only" : "console_only",
        balanceUsd: null,
        totalCreditsUsd: null,
        totalUsedUsd: null,
        currency: "USD",
        isFreeTier: false,
        freeDailyUsed: null,
        freeDailyLimit: null,
        freeDailyRemaining: null,
        quotaHint,
        note: "Alibaba Cloud DashScope (Qwen) memisahkan saldo tunai ke Alibaba Cloud BSS / Model Studio Console (API key inferensi tidak menampilkan saldo tunai).",
        consoleUrl: "https://modelstudio.console.alibabacloud.com/",
      };
    }

    if (vendor === "groq") {
      return {
        creditStatus: "console_only",
        balanceUsd: null,
        totalCreditsUsd: null,
        totalUsedUsd: null,
        currency: "USD",
        isFreeTier: true,
        freeDailyUsed: null,
        freeDailyLimit: null,
        freeDailyRemaining: null,
        quotaHint: "Limit RPM/TPM dibaca live dari header saat uji/pakai model",
        note: "Groq tidak menyediakan public API saldo kredit — cek penggunaan di Groq Console.",
        consoleUrl: "https://console.groq.com/settings/billing",
      };
    }

    if (vendor === "gemini") {
      return {
        creditStatus: "console_only",
        balanceUsd: null,
        totalCreditsUsd: null,
        totalUsedUsd: null,
        currency: "USD",
        isFreeTier: true,
        freeDailyUsed: null,
        freeDailyLimit: null,
        freeDailyRemaining: null,
        quotaHint: null,
        note: "Google AI Studio (Gemini) tidak menyediakan REST API saldo — cek kuota di AI Studio Billing.",
        consoleUrl: "https://aistudio.google.com/",
      };
    }

    return {
      creditStatus: "console_only",
      balanceUsd: null,
      totalCreditsUsd: null,
      totalUsedUsd: null,
      currency: "USD",
      isFreeTier: false,
      freeDailyUsed: null,
      freeDailyLimit: null,
      freeDailyRemaining: null,
      quotaHint: null,
      note: "Provider OpenAI-Compatible tidak menyediakan endpoint standar saldo kredit.",
      consoleUrl: null,
    };
  } catch (err: any) {
    return {
      creditStatus: "error",
      balanceUsd: null,
      totalCreditsUsd: null,
      totalUsedUsd: null,
      currency: "USD",
      isFreeTier: false,
      freeDailyUsed: null,
      freeDailyLimit: null,
      freeDailyRemaining: null,
      quotaHint: null,
      note: `Gagal memeriksa saldo provider: ${err?.message || "timeout"}`,
      consoleUrl: null,
    };
  }
}
