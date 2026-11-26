import { Tx } from "../../../../db/client";
import { successResponse } from "../../../../logs";
import { syncWalletSnapshotAction } from "../../../billing/actions/sync-wallet.helper";
import { listActivePresetsAction } from "../presets/actions/list-active-presets.action";
import { getOwnerSubscriptionTierAction } from "../presets/actions/get-owner-subscription-tier.action";
import type { OwnerAccessiblePresetCard } from "../presets/preset.types";

/**
 * Controller untuk GET /api/owner/personalisasi/models
 * Mengambil katalog 4 model AI teruji dari database ai_model_presets beserta status aksesibilitasnya.
 */
export async function getAvailableBotModelsController({
  owner,
  runOwnerTx,
}: {
  owner: { id: string };
  runOwnerTx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
}) {
  const result = await runOwnerTx(async (tx) => {
    const subscription = await getOwnerSubscriptionTierAction(tx, owner.id);
    const wallet = await syncWalletSnapshotAction(tx, owner.id);
    const presets = await listActivePresetsAction(tx);

    const [botConfig] = await tx<{
      selected_model_id: string | null;
      assistant_model_id: string | null;
      admin_model_id: string | null;
    }[]>`
      SELECT selected_model_id, assistant_model_id, admin_model_id
      FROM bot_configs
      WHERE owner_id = ${owner.id}::uuid
      LIMIT 1;
    `;

    const defaultFreeCode =
      presets.find((p) => p.tier_required === "free")?.preset_code || "nemotron-free";
    const savedAssistant =
      botConfig?.assistant_model_id || botConfig?.selected_model_id || defaultFreeCode;
    const savedAdmin = botConfig?.admin_model_id || defaultFreeCode;
    const creditExhausted = wallet.creditExhausted;
    const canUseProModels = subscription.is_pro && !creditExhausted;

    const assistantSelection = creditExhausted ? defaultFreeCode : savedAssistant;
    const adminSelection = creditExhausted ? defaultFreeCode : savedAdmin;
    const currentSelection = assistantSelection;

    const models: OwnerAccessiblePresetCard[] = presets.map((p) => {
      const isAccessible = canUseProModels ? true : p.tier_required === "free";
      const isCurrent = p.preset_code === currentSelection || p.model_id === currentSelection;

      return {
        id: p.id,
        preset_code: p.preset_code,
        model_id: p.model_id,
        name: p.display_name,
        display_name: p.display_name,
        badge: p.badge,
        description: p.description,
        tier: p.tier_required,
        jenis: p.tier_required === "free" ? "Gratis" : "Berbayar",
        tipe: p.supports_vision && p.supports_audio ? "LMM" : p.supports_vision ? "VLM" : "LLM",
        score: p.score,
        allowed_personas: p.allowed_personas || "both",
        supports_vision: p.supports_vision,
        supports_audio: p.supports_audio,
        supports_web_search: p.supports_web_search,
        supports_reasoning: p.supports_reasoning,
        is_accessible: isAccessible,
        is_current: isCurrent,
      };
    });

    return {
      subscription,
      credit_exhausted: creditExhausted,
      wallet_balance_usd: wallet.totalProCreditUsd,
      saved_assistant_model_id: savedAssistant,
      saved_admin_model_id: savedAdmin,
      current_model_id: currentSelection,
      current_assistant_model_id: assistantSelection,
      current_admin_model_id: adminSelection,
      models,
      data: {
        subscription,
        credit_exhausted: creditExhausted,
        wallet_balance_usd: wallet.totalProCreditUsd,
        saved_assistant_model_id: savedAssistant,
        saved_admin_model_id: savedAdmin,
        current_model_id: currentSelection,
        current_assistant_model_id: assistantSelection,
        current_admin_model_id: adminSelection,
        models,
      },
    };
  });

  return successResponse(result, "Daftar model AI bot teruji berhasil diambil.");
}
