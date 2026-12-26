import { withSystemContext } from '../../../db/client';
import { decryptBytes } from '../../../lib/crypto';
import type { AiProviderDriverType, AiProviderRuntimeConfig } from '../types';

interface CachedProviderSnapshot {
  loadedAt: number;
  providers: Map<string, AiProviderRuntimeConfig>;
  providersList: AiProviderRuntimeConfig[];
  modelToProviderId: Map<string, string>;
}

const CACHE_TTL_MS = 60_000;
const DEFAULT_DRIVER_PRIORITY: AiProviderDriverType[] = [
  'vercel_gateway',
  'openrouter',
  'groq',
  'gemini_openai',
  'qwen_dashscope',
  'huggingface_router',
  'openai_compatible',
];

let cachedSnapshot: CachedProviderSnapshot | null = null;
let inflightLoad: Promise<CachedProviderSnapshot> | null = null;

/**
 * Mengosongkan cache provider DB agar perubahan dari Panel Admin langsung aktif.
 */
export function invalidateDbProviderCache(): void {
  cachedSnapshot = null;
}

async function loadProviderSnapshot(): Promise<CachedProviderSnapshot> {
  const now = Date.now();
  if (cachedSnapshot && now - cachedSnapshot.loadedAt < CACHE_TTL_MS) {
    return cachedSnapshot;
  }
  if (inflightLoad) return inflightLoad;

  inflightLoad = (async () => {
    const providers = new Map<string, AiProviderRuntimeConfig>();
    const providersList: AiProviderRuntimeConfig[] = [];
    const modelToProviderId = new Map<string, string>();

    try {
      await withSystemContext(async (tx) => {
        const providerRows = await tx<any[]>`
          SELECT id, provider_code, driver_type, base_url, api_key_enc, extra_headers
          FROM ai_providers
          WHERE is_active = true
            AND api_key_enc IS NOT NULL
          ORDER BY created_at ASC;
        `;

        for (const r of providerRows) {
          let apiKey = '';
          try {
            apiKey = r.api_key_enc ? decryptBytes(r.api_key_enc) : '';
          } catch {
            apiKey = '';
          }
          if (!apiKey) continue;

          const cfg: AiProviderRuntimeConfig = {
            providerCode: String(r.provider_code),
            driverType: r.driver_type as AiProviderDriverType,
            baseUrl: String(r.base_url || '').replace(/\/+$/, ''),
            apiKey,
            extraHeaders:
              typeof r.extra_headers === 'object' && r.extra_headers !== null
                ? r.extra_headers
                : {},
          };
          providers.set(String(r.id), cfg);
          providersList.push(cfg);
        }

        const presetRows = await tx<{ model_id: string; provider_id: string | null }[]>`
          SELECT model_id, provider_id
          FROM ai_model_presets
          WHERE is_active = true
            AND provider_id IS NOT NULL
          ORDER BY priority_order ASC, created_at ASC;
        `;

        for (const p of presetRows) {
          const mid = String(p.model_id || '').trim();
          const pid = p.provider_id ? String(p.provider_id) : '';
          if (mid && pid && providers.has(pid) && !modelToProviderId.has(mid)) {
            modelToProviderId.set(mid, pid);
          }
        }
      });
    } catch {
      // Biarkan snapshot kosong agar pemanggil menerima error konfigurasi yang jelas
    }

    const snap: CachedProviderSnapshot = {
      loadedAt: Date.now(),
      providers,
      providersList,
      modelToProviderId,
    };
    cachedSnapshot = snap;
    return snap;
  })().finally(() => {
    inflightLoad = null;
  });

  return inflightLoad;
}

function getPreferredDriverOrder(modelId?: string): AiProviderDriverType[] {
  const m = (modelId || '').toLowerCase();
  if (m.includes(':free')) {
    return ['openrouter', ...DEFAULT_DRIVER_PRIORITY.filter((d) => d !== 'openrouter')];
  }
  if (m.startsWith('models/gemini')) {
    return ['gemini_openai', ...DEFAULT_DRIVER_PRIORITY.filter((d) => d !== 'gemini_openai')];
  }
  return DEFAULT_DRIVER_PRIORITY;
}

/**
 * Memilih konfigurasi provider AI aktif secara murni dari PostgreSQL (ai_providers & ai_model_presets)
 * untuk layanan internal (Guardrail Judge, Memory Distiller, Moderation Verifier, Translator, dll.).
 */
export async function resolveDbProviderForModel(
  modelId?: string
): Promise<AiProviderRuntimeConfig | null> {
  const snap = await loadProviderSnapshot();
  if (snap.providersList.length === 0) return null;

  const cleanModel = (modelId || '').trim();
  if (cleanModel) {
    const matchedPid = snap.modelToProviderId.get(cleanModel);
    if (matchedPid) {
      const matched = snap.providers.get(matchedPid);
      if (matched) return matched;
    }
  }

  for (const driver of getPreferredDriverOrder(cleanModel)) {
    const found = snap.providersList.find((p) => p.driverType === driver);
    if (found) return found;
  }

  return snap.providersList[0] || null;
}
