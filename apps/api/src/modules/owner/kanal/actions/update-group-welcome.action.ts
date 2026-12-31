import { Tx } from "../../../../db/client";
import { syncWalletSnapshotAction } from "../../../billing/actions/sync-wallet.helper";
import { ChannelAccessRule, UpdateGroupWelcomeInput } from "../kanal-access.types";
import { MAX_WELCOME_TEMPLATE_LENGTH } from "../helpers/welcome-template.renderer";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Memperbarui konfigurasi sapaan member baru (Group Welcome Message) untuk satu grup milik owner.
 * Template dinamis tersedia untuk semua paket (Gratis & Pro); Variasi AI Natural khusus Paket Pro.
 */
export async function updateGroupWelcomeAction(
  tx: Tx,
  ownerId: string,
  ruleId: string,
  input: UpdateGroupWelcomeInput
): Promise<ChannelAccessRule> {
  const cleanRuleId = (ruleId || "").trim();
  if (!UUID_REGEX.test(cleanRuleId)) {
    throw new Error("ID aturan grup tidak valid.");
  }

  const [existing] = await tx<ChannelAccessRule[]>`
    SELECT id, owner_id, channel, target_type, target_id, target_name,
           custom_label, status, persona_mode, trigger_mode,
           welcome_enabled, welcome_template, welcome_mention_member,
           welcome_delay_seconds, welcome_ai_enhance,
           behavior_summary, behavior_analyzed_at, last_interaction_at,
           created_at, updated_at
    FROM channel_access_rules
    WHERE id = ${cleanRuleId}::uuid
      AND owner_id = ${ownerId}::uuid
    LIMIT 1;
  `;

  if (!existing) {
    throw new Error("Aturan grup tidak ditemukan pada akun bisnis Anda.");
  }

  if (existing.target_type !== "group") {
    throw new Error("Sapaan member baru hanya dapat dikonfigurasi untuk target bertipe Grup.");
  }

  const nextAiEnhance =
    input.welcome_ai_enhance !== undefined
      ? Boolean(input.welcome_ai_enhance)
      : Boolean(existing.welcome_ai_enhance);

  if (nextAiEnhance) {
    const wallet = await syncWalletSnapshotAction(tx, ownerId);
    if (!wallet.isPro) {
      throw new Error(
        "Variasi AI Natural khusus akun Paket Pro. Template sapaan dinamis tetap tersedia gratis untuk semua paket."
      );
    }
  }

  const rawTemplate =
    input.welcome_template !== undefined
      ? (input.welcome_template ?? "").trim()
      : existing.welcome_template ?? "";

  if (rawTemplate.length > MAX_WELCOME_TEMPLATE_LENGTH) {
    throw new Error(
      `Template sapaan terlalu panjang (maksimal ${MAX_WELCOME_TEMPLATE_LENGTH} karakter).`
    );
  }

  const cleanTemplate = rawTemplate.length > 0 ? rawTemplate : null;
  const nextMention =
    input.welcome_mention_member !== undefined
      ? Boolean(input.welcome_mention_member)
      : existing.welcome_mention_member;

  const rawDelay =
    input.welcome_delay_seconds !== undefined
      ? Number(input.welcome_delay_seconds)
      : existing.welcome_delay_seconds;
  const nextDelay = Number.isFinite(rawDelay)
    ? Math.max(0, Math.min(30, Math.round(rawDelay)))
    : 3;

  const [updated] = await tx<ChannelAccessRule[]>`
    UPDATE channel_access_rules
    SET welcome_enabled = ${Boolean(input.welcome_enabled)},
        welcome_template = ${cleanTemplate},
        welcome_mention_member = ${nextMention},
        welcome_delay_seconds = ${nextDelay},
        welcome_ai_enhance = ${nextAiEnhance},
        updated_at = now()
    WHERE id = ${cleanRuleId}::uuid
      AND owner_id = ${ownerId}::uuid
    RETURNING id, owner_id, channel, target_type, target_id, target_name,
              custom_label, status, persona_mode, trigger_mode,
              welcome_enabled, welcome_template, welcome_mention_member,
              welcome_delay_seconds, welcome_ai_enhance,
              behavior_summary, behavior_analyzed_at, last_interaction_at,
              created_at, updated_at;
  `;

  return {
    ...updated,
    is_owner: false,
  };
}
