import { afterAll, afterEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { adminSql, withOwnerContext } from "../../../src/db/client";
import { createOAuthState } from "../../../src/lib/crypto";
import {
  setGoogleOAuthAdapter,
  resetGoogleOAuthAdapter,
} from "../../../src/adapters/oauth/google";
import {
  googleAuthCallbackController,
  getMeController,
} from "../../../src/modules/auth/auth.controller";
import { dismissOnboardingController } from "../../../src/modules/owner/onboarding/controllers/dismiss-onboarding.controller";
import { getOnboardingStatus } from "../../../src/modules/owner/onboarding/actions/get-onboarding-status.action";
import { executeOnboardingTransaction } from "../../../src/modules/owner/onboarding/actions/execute-onboarding.action";

describe("Onboarding First-Time Gmail Offer & Dashboard Landing", () => {
  const createdUserIds: string[] = [];

  afterEach(() => {
    resetGoogleOAuthAdapter();
  });

  afterAll(async () => {
    for (const uid of createdUserIds) {
      await adminSql`DELETE FROM users WHERE id = ${uid}::uuid;`;
    }
  });

  function createCookieBag(stateValue?: string) {
    const bag: Record<string, any> = {
      oauth_state: {
        value: stateValue,
        remove: () => {
          bag.oauth_state.value = undefined;
        },
      },
      meseid_oauth_state: { value: stateValue },
      meseid_session: {
        value: "",
        set: (opts: any) => {
          bag.meseid_session.value = opts.value;
        },
        remove: () => {
          bag.meseid_session.value = "";
        },
      },
    };
    return bag;
  }

  it("memverifikasi skema onboarding_offer_pending & batas baris AGENTS.md (< 400)", () => {
    const schemaPath = path.resolve(
      __dirname,
      "../../../src/db/schema/02_tables/01_tenancy.sql"
    );
    expect(fs.existsSync(schemaPath)).toBe(true);
    const sqlText = fs.readFileSync(schemaPath, "utf8");
    expect(sqlText).toContain("onboarding_offer_pending");
    expect(sqlText).toContain("DEFAULT false");

    const checkedFiles = [
      "../../../src/modules/auth/auth.model.ts",
      "../../../src/modules/auth/auth.controller.ts",
      "../../../src/modules/owner/onboarding/actions/dismiss-onboarding.action.ts",
      "../../../src/modules/owner/onboarding/controllers/dismiss-onboarding.controller.ts",
      "../../../src/routes/owner.ts",
      "../../../src/routes/owner.schemas.ts",
    ];
    for (const rel of checkedFiles) {
      const lines = fs.readFileSync(path.resolve(__dirname, rel), "utf8").split("\n").length;
      expect(lines).toBeLessThanOrEqual(400);
    }
  });

  it("registrasi Gmail baru mendarat di /dashboard dengan onboarding_offer_pending=true, lalu hilang setelah dismiss / login ulang", async () => {
    const suffix = crypto.randomBytes(6).toString("hex");
    const email = `onboarding-offer-${suffix}@example.com`;
    const sub = `google-sub-${suffix}`;

    setGoogleOAuthAdapter({
      getAuthorizationUrl: () => "https://accounts.google.com/o/oauth2/v2/auth",
      exchangeCode: async () => ({
        tokens: { access_token: "test-access-token", scope: "openid email profile" },
        profile: { sub, email, name: "Owner Baru Test", email_verified: true },
      }),
    });

    // 1. Pendaftaran pertama kali wajib diarahkan ke /overview agar owner baru bebas pilih isi panduan atau lewati ke /dashboard
    const nonce1 = crypto.randomBytes(16).toString("hex");
    const state1 = createOAuthState({ nonce: nonce1, returnUrl: "/dashboard", origin: "http://localhost:5173" });
    const cookies1 = createCookieBag(state1);

    const firstLoginRes: any = await googleAuthCallbackController({
      query: { code: "dummy-code-1", state: state1 },
      cookie: cookies1,
      set: {},
      redirect: (url: string) => ({ redirectedTo: url }),
      headers: { host: "localhost:5173" },
    });

    expect(firstLoginRes.status).toBe("ok");
    expect(firstLoginRes.redirectTo).toBe("/overview");
    const userId = firstLoginRes.user.id as string;
    const ownerId = firstLoginRes.user.ownerId as string;
    createdUserIds.push(userId);

    const meFirst = await getMeController({
      user: { id: userId, email, role: "owner", status: "active" },
    });
    expect(meFirst.owner?.onboarding_completed).toBe(false);
    expect(meFirst.owner?.onboarding_offer_pending).toBe(true);

    // 2. Dismiss tombol penawaran onboarding via controller
    const dismissRes: any = await dismissOnboardingController({
      owner: { id: ownerId },
      runOwnerTx: (fn) => withOwnerContext(ownerId, userId, fn),
    });
    expect(dismissRes.status).toBe("ok");
    expect(dismissRes.onboardingOfferPending).toBe(false);

    const statusAfterDismiss = await withOwnerContext(ownerId, userId, (tx) =>
      getOnboardingStatus(tx, ownerId)
    );
    expect(statusAfterDismiss.onboardingOfferPending).toBe(false);
    expect(statusAfterDismiss.onboardingCompleted).toBe(false);

    // 3. Simulasi jika onboarding_offer_pending sempat masih true saat user login ulang dengan Gmail yang sama
    await adminSql`
      UPDATE owners SET onboarding_offer_pending = true WHERE id = ${ownerId}::uuid;
    `;
    const nonce2 = crypto.randomBytes(16).toString("hex");
    const state2 = createOAuthState({ nonce: nonce2, returnUrl: "/overview", origin: "http://localhost:5173" });
    const reloginRes: any = await googleAuthCallbackController({
      query: { code: "dummy-code-2", state: state2 },
      cookie: createCookieBag(state2),
      set: {},
      redirect: (url: string) => ({ redirectedTo: url }),
      headers: { host: "localhost:5173" },
    });

    expect(reloginRes.redirectTo).toBe("/dashboard");

    const meRelogin = await getMeController({
      user: { id: userId, email, role: "owner", status: "active" },
    });
    expect(meRelogin.owner?.onboarding_offer_pending).toBe(false);
  });

  it("executeOnboardingTransaction menyetel onboarding_completed=true dan onboarding_offer_pending=false", async () => {
    const [owner] = await adminSql<{ id: string }[]>`
      SELECT id FROM owners LIMIT 1;
    `;
    expect(owner).toBeTruthy();

    await adminSql.begin(async (tx) => {
      await tx`UPDATE owners SET onboarding_offer_pending = true WHERE id = ${owner.id}::uuid;`;

      await executeOnboardingTransaction(tx, owner.id, {
        businessName: "Uji Onboarding Test",
        businessType: "jasa",
      });

      const status = await getOnboardingStatus(tx, owner.id);
      expect(status.onboardingCompleted).toBe(true);
      expect(status.onboardingOfferPending).toBe(false);
      throw new Error("ROLLBACK_TEST_TX");
    }).catch((err) => {
      if (!String(err?.message).includes("ROLLBACK_TEST_TX")) throw err;
    });
  });
});
