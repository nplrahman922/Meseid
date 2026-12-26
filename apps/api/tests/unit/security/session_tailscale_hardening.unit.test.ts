import { describe, expect, it, beforeEach } from "bun:test";
import {
  ADMIN_SESSION_DURATION_MS,
  OWNER_SESSION_DURATION_MS,
  getSessionCookieOptions,
  getSessionDurationMs,
  signSession,
  verifySession,
} from "../../../src/lib/session";
import {
  clearLocalRevokedSessions,
  isSessionRevoked,
  revokeSession,
} from "../../../src/lib/session-revocation";
import { DefaultGoogleOAuthAdapter } from "../../../src/adapters/oauth/google";
import { createOAuthState } from "../../../src/lib/crypto";
import { googleAuthCallbackController } from "../../../src/modules/auth/auth.controller";
import { GOOGLE_DRIVE_FILE_SCOPE } from "../../../src/modules/auth/actions/verify-drive-scope.helper";

describe("Tailscale-Style Session & OAuth Hardening", () => {
  beforeEach(() => {
    clearLocalRevokedSessions();
  });

  it("Admin session berlaku 12 jam dan Owner session berlaku 24 jam", () => {
    expect(ADMIN_SESSION_DURATION_MS).toBe(12 * 60 * 60 * 1000);
    expect(OWNER_SESSION_DURATION_MS).toBe(24 * 60 * 60 * 1000);
    expect(getSessionDurationMs("admin")).toBe(ADMIN_SESSION_DURATION_MS);
    expect(getSessionDurationMs("owner")).toBe(OWNER_SESSION_DURATION_MS);

    const adminToken = signSession({ userId: "u-admin", role: "admin", email: "admin@test.id" });
    const ownerToken = signSession({ userId: "u-owner", ownerId: "o-1", role: "owner", email: "owner@test.id" });

    const adminPayload = verifySession(adminToken);
    const ownerPayload = verifySession(ownerToken);

    expect(adminPayload?.jti).toBeDefined();
    expect(ownerPayload?.jti).toBeDefined();
    expect(adminPayload!.exp - adminPayload!.iat!).toBe(ADMIN_SESSION_DURATION_MS);
    expect(ownerPayload!.exp - ownerPayload!.iat!).toBe(OWNER_SESSION_DURATION_MS);

    expect(getSessionCookieOptions("admin").maxAge).toBe(12 * 60 * 60);
    expect(getSessionCookieOptions("owner").maxAge).toBe(24 * 60 * 60);
  });

  it("Revokasi sesi di sisi server langsung mematikan token setelah logout", async () => {
    const token = signSession({ userId: "u-1", ownerId: "o-1", role: "owner" });
    const payload = verifySession(token);
    expect(payload).not.toBeNull();
    expect(await isSessionRevoked(token, payload)).toBe(false);

    await revokeSession(token, payload);
    expect(await isSessionRevoked(token, payload)).toBe(true);
  });

  it("Login SSO biasa tidak memaksa prompt=consent / access_type=offline, sedangkan fitur Calendar/Drive memintanya", () => {
    const adapter = new DefaultGoogleOAuthAdapter();

    const ssoUrl = new URL(adapter.getAuthorizationUrl("state-sso"));
    expect(ssoUrl.searchParams.get("access_type")).toBeNull();
    expect(ssoUrl.searchParams.get("prompt")).toBeNull();
    expect(ssoUrl.searchParams.get("include_granted_scopes")).toBe("true");

    const featureUrl = new URL(adapter.getAuthorizationUrl("state-feat", undefined, [GOOGLE_DRIVE_FILE_SCOPE]));
    expect(featureUrl.searchParams.get("access_type")).toBe("offline");
    expect(featureUrl.searchParams.get("prompt")).toBe("consent");
  });

  it("Callback OAuth menolak request tanpa cookie oauth_state (anti Login CSRF)", async () => {
    const state = createOAuthState({ returnUrl: "/dashboard" });
    const setObj: { status?: number | string } = {};

    const res = (await googleAuthCallbackController({
      query: { code: "dummy-code", state },
      cookie: { oauth_state: { value: undefined, remove: () => {} } },
      set: setObj,
      headers: {},
      redirect: (u) => u,
    })) as any;

    expect(setObj.status).toBe(400);
    expect(res.error).toBe("INVALID_STATE");
  });
});
