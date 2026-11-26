import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { withAdminContext, withSystemContext } from "../../src/db/client";
import { migrateEnvGatewayToDbAction } from "../../src/modules/admin/ai-platform/actions/migrate-env-gateway.action";
import { toggleAdminPresetAction } from "../../src/modules/admin/ai-platform/actions/manage-admin-preset.action";
import { PresetResolver } from "../../src/modules/chat/pipeline/preset-resolver";

describe("Pure DB AI Providers & Dynamic Default Free Preset", () => {
  test("1. Seluruh berkas terkait mematuhi batas baris AGENTS.md (< 400 baris)", () => {
    const files = [
      join(process.cwd(), "src/modules/chat/pipeline/default-free-preset.helper.ts"),
      join(process.cwd(), "src/modules/chat/pipeline/preset-resolver.ts"),
      join(process.cwd(), "src/modules/admin/ai-platform/actions/migrate-env-gateway.action.ts"),
      join(process.cwd(), "src/modules/admin/ai-platform/actions/manage-admin-preset.action.ts"),
      join(process.cwd(), "src/modules/admin/ai-platform/actions/list-ai-providers.action.ts"),
      join(process.cwd(), "src/modules/admin/ai-platform/actions/list-admin-presets.action.ts"),
      join(process.cwd(), "src/modules/admin/ai-platform/actions/upsert-admin-preset.action.ts"),
      join(process.cwd(), "src/adapters/ai/audio/audio-transcriber.ts"),
      join(process.cwd(), "src/adapters/ai/catalog/model-catalog.ts"),
    ];
    for (const f of files) {
      const lines = readFileSync(f, "utf8").split(/\r?\n/).length;
      expect(lines).toBeLessThanOrEqual(400);
    }
  });

  test("2. migrateEnvGatewayToDbAction memindahkan seluruh preset provider_id=NULL ke ai_providers & mengizinkan toggle nemotron-free bila ada preset gratis lain", async () => {
    const res = await withAdminContext("00000000-0000-0000-0000-000000000001", async (tx) => {
      const migrated = await migrateEnvGatewayToDbAction(tx, "vck_test_dummy_key_1234567890abcdef");
      const [orphans] = await tx<{ cnt: number }[]>`
        SELECT count(*)::int AS cnt FROM ai_model_presets WHERE provider_id IS NULL;
      `;
      const [nemotron] = await tx<{ id: string; is_active: boolean }[]>`
        SELECT id, is_active FROM ai_model_presets WHERE preset_code = 'nemotron-free' LIMIT 1;
      `;
      const [otherFree] = await tx<{ cnt: number }[]>`
        SELECT count(*)::int AS cnt
        FROM ai_model_presets mp
        JOIN ai_providers ap ON ap.id = mp.provider_id
        WHERE mp.tier_required = 'free'
          AND mp.is_active = true
          AND ap.is_active = true
          AND mp.preset_code != 'nemotron-free';
      `;

      let toggledOffOk = false;
      if (nemotron && Number(otherFree?.cnt || 0) > 0) {
        const toggled = await toggleAdminPresetAction(tx, nemotron.id, false, null);
        toggledOffOk = toggled.isActive === false;
        // Pulihkan kembali untuk pengujian berikutnya
        await toggleAdminPresetAction(tx, nemotron.id, true, null);
      }

      return {
        providerId: migrated.providerId,
        orphanCount: Number(orphans?.cnt || 0),
        otherFreeCount: Number(otherFree?.cnt || 0),
        toggledOffOk,
      };
    });

    expect(res.providerId).toBeTruthy();
    expect(res.orphanCount).toBe(0);
    if (res.otherFreeCount > 0) {
      expect(res.toggledOffOk).toBe(true);
    }
  });

  test("3. PresetResolver tetap berhasil memfallback ke preset Gratis aktif lain di DB meski nemotron-free dinonaktifkan", async () => {
    const owner = await withSystemContext(async (tx) => {
      const [row] = await tx<{ id: string }[]>`
        SELECT id FROM owners WHERE status = 'active' LIMIT 1;
      `;
      return row || null;
    });
    expect(owner?.id).toBeTruthy();

    await withSystemContext(async (tx) => {
      await tx`UPDATE ai_model_presets SET is_active = false WHERE preset_code = 'nemotron-free';`;
    });

    try {
      const resolved = await PresetResolver.resolveRuntimePreset(owner!.id, "admin");
      expect(resolved).toBeTruthy();
      expect(resolved.tier_required).toBe("free");
      expect(resolved.preset_code).not.toBe("nemotron-free");
      expect(resolved.provider_id).toBeTruthy();
    } finally {
      await withSystemContext(async (tx) => {
        await tx`UPDATE ai_model_presets SET is_active = true WHERE preset_code = 'nemotron-free';`;
      });
    }
  });
});
