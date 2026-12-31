import { getRedisClient } from '../redis/client';
import { createModuleLogger } from '../logs';

const logger = createModuleLogger('group-welcome-client');

const COOLDOWN_SECONDS = 3600; // 60 menit anti-spam per member per grup
const memoryCooldowns = new Map<string, number>();

export interface GroupWelcomeMemberPayload {
  id: string;
  name?: string | null;
  username?: string | null;
  mentionToken?: string | null;
}

export interface ResolveGroupWelcomeRequest {
  channel: 'whatsapp' | 'telegram';
  session_id?: string;
  bot_id?: string;
  owner_id?: string;
  phone_number?: string;
  group_id: string;
  group_name?: string;
  new_members: GroupWelcomeMemberPayload[];
}

export interface ResolveGroupWelcomeResponse {
  should_send: boolean;
  reason?: string;
  message?: string;
  delay_seconds?: number;
  mention_member?: boolean;
  ai_enhanced?: boolean;
}

function sweepMemoryCooldowns(nowMs: number): void {
  if (memoryCooldowns.size < 500) return;
  for (const [key, exp] of memoryCooldowns.entries()) {
    if (exp <= nowMs) memoryCooldowns.delete(key);
  }
}

/**
 * Menyaring anggota baru yang baru saja disapa dalam 60 menit terakhir (anti-spam keluar-masuk grup).
 */
export async function filterMembersByWelcomeCooldown(
  channel: 'whatsapp' | 'telegram',
  scopeId: string,
  groupId: string,
  members: GroupWelcomeMemberPayload[]
): Promise<GroupWelcomeMemberPayload[]> {
  if (members.length === 0) return [];
  const redis = await getRedisClient().catch(() => null);
  const nowMs = Date.now();
  sweepMemoryCooldowns(nowMs);

  const allowed: GroupWelcomeMemberPayload[] = [];
  for (const member of members) {
    const cleanMemberId = (member.id || '').trim();
    if (!cleanMemberId) continue;
    const key = `meseid:welcome_cd:${channel}:${scopeId}:${groupId}:${cleanMemberId}`;

    if (redis) {
      try {
        const res = await redis.set(key, '1', 'EX', COOLDOWN_SECONDS, 'NX');
        if (res === 'OK') allowed.push(member);
        continue;
      } catch {
        // Fallback ke memory map jika Redis transient error
      }
    }

    const existingExp = memoryCooldowns.get(key) || 0;
    if (existingExp <= nowMs) {
      memoryCooldowns.set(key, nowMs + COOLDOWN_SECONDS * 1000);
      allowed.push(member);
    }
  }

  return allowed;
}

/**
 * Memanggil POST /api/internal/group-welcome/resolve pada Backend API.
 */
export async function resolveGroupWelcomeFromApi(
  payload: ResolveGroupWelcomeRequest
): Promise<ResolveGroupWelcomeResponse> {
  const apiUrl = (process.env.API_INTERNAL_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const secret = process.env.INTERNAL_API_SECRET || '';
  const targetUrl = `${apiUrl}/api/internal/group-welcome/resolve`;

  try {
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-secret': secret,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(18_000),
    });

    if (!res.ok) {
      logger.warn(`Gagal resolve group welcome (${payload.channel}/${payload.group_id}): HTTP ${res.status}`);
      return { should_send: false, reason: `http_${res.status}` };
    }

    const json = (await res.json()) as any;
    const data = json?.data;
    if (!data || !data.should_send || !data.message) {
      return { should_send: false, reason: data?.reason || 'disabled' };
    }

    return {
      should_send: true,
      message: String(data.message),
      delay_seconds: typeof data.delay_seconds === 'number' ? data.delay_seconds : 3,
      mention_member: Boolean(data.mention_member),
      ai_enhanced: Boolean(data.ai_enhanced),
    };
  } catch (err: any) {
    logger.warn(`Error menghubungi group-welcome resolver: ${err.message}`);
    return { should_send: false, reason: 'network_error' };
  }
}
