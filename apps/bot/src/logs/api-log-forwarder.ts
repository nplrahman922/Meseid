const SENSITIVE_KEY_RE =
  /password|secret|token|apikey|api_key|authorization|cookie|content|prompt|reply|messages|text|body|phone|jid|qr|base64/i;

const DEDUP_WINDOW_MS = 30_000;
const recentKeys = new Map<string, number>();
let inFlight = 0;

function redactText(raw: string): string {
  return raw
    .replace(/\b(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1[REDACTED]')
    .replace(/\b(sk-|gsk_|vck_|hf_|AIza)[A-Za-z0-9_-]{8,}/g, '$1[REDACTED]')
    .slice(0, 500);
}

function sanitizeContext(context?: Record<string, any>, err?: any): Record<string, any> {
  const safe: Record<string, any> = {};
  if (context && typeof context === 'object') {
    for (const [k, v] of Object.entries(context)) {
      if (SENSITIVE_KEY_RE.test(k)) continue;
      if (v === null || typeof v === 'number' || typeof v === 'boolean') {
        safe[k] = v;
      } else if (typeof v === 'string') {
        safe[k] = redactText(v).slice(0, 180);
      }
    }
  }
  if (err) {
    safe.errorSummary = redactText(err instanceof Error ? err.message : String(err)).slice(0, 240);
  }
  return safe;
}

/**
 * Mengirim log operasional/error dari Bot Gateway (WA & Telegram) ke API /api/internal/system-logs
 * secara non-blocking, Zero-PII, dan ter-deduplikasi.
 */
export function forwardBotLogToApi(
  level: 'info' | 'warn' | 'error',
  moduleName: string,
  message: string,
  context?: Record<string, any>,
  err?: any
): void {
  if (process.env.NODE_ENV === 'test') return;
  const secret = process.env.INTERNAL_API_SECRET || '';
  if (!secret) return;
  if (inFlight >= 4) return;

  const rawComp = (moduleName || 'bot-gateway').toLowerCase();
  const component = rawComp.startsWith('bot-') ? rawComp : `bot-${rawComp}`;
  if (component === 'bot-api-log-forwarder') return;

  const cleanMsg = redactText(message || '');
  if (!cleanMsg) return;

  const dedupKey = `${level}:${component}:${cleanMsg.slice(0, 80)}`;
  const now = Date.now();
  const prev = recentKeys.get(dedupKey);
  if (prev && now - prev < DEDUP_WINDOW_MS) return;
  recentKeys.set(dedupKey, now);
  if (recentKeys.size > 150) {
    for (const [k, ts] of recentKeys.entries()) {
      if (now - ts > DEDUP_WINDOW_MS * 2) recentKeys.delete(k);
    }
  }

  const apiUrl = (process.env.API_INTERNAL_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const metadata = sanitizeContext(context, err);

  inFlight += 1;
  fetch(`${apiUrl}/api/internal/system-logs`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-internal-secret': secret,
    },
    body: JSON.stringify({
      level,
      component: component.slice(0, 64),
      code: typeof context?.code === 'string' ? context.code.slice(0, 64) : undefined,
      message: cleanMsg,
      metadata,
    }),
    signal: AbortSignal.timeout(3000),
  })
    .catch(() => {
      // Silent fail: tidak boleh pernah mengganggu sesi WA/Telegram
    })
    .finally(() => {
      inFlight = Math.max(0, inFlight - 1);
    });
}
