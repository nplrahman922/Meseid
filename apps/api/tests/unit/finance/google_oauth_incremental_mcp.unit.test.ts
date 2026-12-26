import { describe, expect, it } from "bun:test";
import { DefaultGoogleOAuthAdapter } from "../../../src/adapters/oauth/google";
import { googleAuthRedirectController } from "../../../src/modules/auth/auth.controller";
import { upsertGoogleConnectionTokensAction } from "../../../src/modules/auth/actions/upsert-google-connection.action";
import {
  GOOGLE_CALENDAR_SCOPES,
  GOOGLE_DRIVE_FILE_SCOPE,
  evaluateGoogleScopeTransition,
  hasDriveFileScopeList,
  resolveRequestedGoogleFeatureScopes,
} from "../../../src/modules/auth/actions/verify-drive-scope.helper";

describe("Fase 0 — Google OAuth Inkremental & Never Downgrade Scopes (TC-MCP-01..07)", () => {
  it("TC-MCP-01: DefaultGoogleOAuthAdapter selalu menyertakan include_granted_scopes=true", () => {
    const adapter = new DefaultGoogleOAuthAdapter();
    const ssoUrl = new URL(adapter.getAuthorizationUrl("state-1"));
    expect(ssoUrl.searchParams.get("include_granted_scopes")).toBe("true");
    expect(ssoUrl.searchParams.get("scope")).toBe("openid email profile");

    const driveUrl = new URL(
      adapter.getAuthorizationUrl("state-2", undefined, [GOOGLE_DRIVE_FILE_SCOPE])
    );
    expect(driveUrl.searchParams.get("include_granted_scopes")).toBe("true");
    expect(driveUrl.searchParams.get("scope")).toContain(GOOGLE_DRIVE_FILE_SCOPE);
  });

  it("TC-MCP-03 & TC-MCP-05: resolveRequestedGoogleFeatureScopes menggabungkan calendar, drive, dan scope aktif", () => {
    expect(hasDriveFileScopeList(["openid", GOOGLE_DRIVE_FILE_SCOPE])).toBe(true);
    expect(hasDriveFileScopeList(["openid", "https://www.googleapis.com/auth/calendar"])).toBe(false);

    const combinedParam = resolveRequestedGoogleFeatureScopes({
      features: "calendar,drive",
    });
    expect(combinedParam).toEqual([...GOOGLE_CALENDAR_SCOPES, GOOGLE_DRIVE_FILE_SCOPE]);

    // Owner sudah connect Calendar, lalu klik fitur Drive -> mempertahankan scope Calendar di request baru
    const incrementalFromCal = resolveRequestedGoogleFeatureScopes({
      features: "drive",
      existingScopes: ["openid", ...GOOGLE_CALENDAR_SCOPES],
    });
    expect(incrementalFromCal).toContain(GOOGLE_DRIVE_FILE_SCOPE);
    expect(incrementalFromCal).toContain("https://www.googleapis.com/auth/calendar");

    // Login SSO biasa (tanpa features/scope) tetap hanya meminta openid/email/profile
    const plainSso = resolveRequestedGoogleFeatureScopes({
      existingScopes: ["openid", ...GOOGLE_CALENDAR_SCOPES, GOOGLE_DRIVE_FILE_SCOPE],
    });
    expect(plainSso).toEqual([]);
  });

  it("TC-MCP-02 & TC-MCP-04: Login SSO Gmail biasa melindungi token Calendar maupun Drive aktif", async () => {
    let executedUpdate = false;
    const tx: any = async (strings: TemplateStringsArray) => {
      const sql = strings.join(" ? ").replace(/\s+/g, " ");
      if (sql.includes("FROM google_connections")) {
        return [
          {
            status: "connected",
            scopes: ["openid", "email", ...GOOGLE_CALENDAR_SCOPES, GOOGLE_DRIVE_FILE_SCOPE],
            has_token: true,
          },
        ];
      }
      if (sql.includes("INSERT INTO google_connections")) executedUpdate = true;
      return [];
    };

    const res = await upsertGoogleConnectionTokensAction(tx, "owner-1", {
      access_token: "sso-only",
      refresh_token: "sso-refresh",
      scope: "openid email profile",
      expires_in: 3600,
    });

    expect(res.preservedCalendarToken).toBe(true);
    expect(res.preservedDriveToken).toBe(true);
    expect(res.downgradeRejected).toBe(false);
    expect(executedUpdate).toBe(false);
  });

  it("TC-MCP-03b: Upgrade inkremental dari Calendar ke Calendar + drive.file sukses menyimpan superset scopes", async () => {
    let savedScopes: string[] = [];
    const tx: any = async (strings: TemplateStringsArray, ...vals: any[]) => {
      const sql = strings.join(" ? ").replace(/\s+/g, " ");
      if (sql.includes("FROM google_connections")) {
        return [
          {
            status: "connected",
            scopes: ["openid", ...GOOGLE_CALENDAR_SCOPES],
            has_token: true,
          },
        ];
      }
      if (sql.includes("INSERT INTO google_connections")) {
        savedScopes = vals[4] as string[];
      }
      return [];
    };

    const res = await upsertGoogleConnectionTokensAction(tx, "owner-1", {
      access_token: "combined-access",
      refresh_token: "combined-refresh",
      scope: `openid email ${GOOGLE_CALENDAR_SCOPES.join(" ")} ${GOOGLE_DRIVE_FILE_SCOPE}`,
      expires_in: 3600,
    });

    expect(res.downgradeRejected).toBe(false);
    expect(res.preservedCalendarToken).toBe(false);
    expect(savedScopes).toContain("https://www.googleapis.com/auth/calendar");
    expect(savedScopes).toContain(GOOGLE_DRIVE_FILE_SCOPE);
  });

  it("TC-MCP-06: Partial consent yang menghilangkan izin Calendar/Drive ditolak aman (Never Downgrade Scopes)", async () => {
    let executedUpdate = false;
    const tx: any = async (strings: TemplateStringsArray) => {
      const sql = strings.join(" ? ").replace(/\s+/g, " ");
      if (sql.includes("FROM google_connections")) {
        return [
          {
            status: "connected",
            scopes: ["openid", ...GOOGLE_CALENDAR_SCOPES, GOOGLE_DRIVE_FILE_SCOPE],
            has_token: true,
          },
        ];
      }
      if (sql.includes("INSERT INTO google_connections")) executedUpdate = true;
      return [];
    };

    // Owner hanya mencentang Drive namun tidak mencentang Calendar saat re-auth
    const res = await upsertGoogleConnectionTokensAction(tx, "owner-1", {
      access_token: "partial-access",
      refresh_token: "partial-refresh",
      scope: `openid email ${GOOGLE_DRIVE_FILE_SCOPE}`,
      expires_in: 3600,
    });

    expect(res.downgradeRejected).toBe(true);
    expect(res.missingScopes).toEqual(["calendar"]);
    expect(res.preservedCalendarToken).toBe(true);
    expect(executedUpdate).toBe(false);
  });

  it("TC-MCP-07: Setelah disconnect eksplisit (status='disconnected'), koneksi baru hanya dengan Drive diperbolehkan", () => {
    const decision = evaluateGoogleScopeTransition({
      existingScopes: [...GOOGLE_CALENDAR_SCOPES],
      incomingScopes: ["openid", GOOGLE_DRIVE_FILE_SCOPE],
      hasExistingToken: false,
      isExistingConnected: false,
    });
    expect(decision.action).toBe("upsert");
    expect(decision.missingScopes).toEqual([]);
  });

  it("TC-MCP-01b: googleAuthRedirectController dengan ?features=calendar,drive menyertakan kedua scope & include_granted_scopes=true", async () => {
    const cookieJar: Record<string, any> = {
      oauth_state: {
        set: () => {},
      },
    };
    const res = (await googleAuthRedirectController({
      query: { features: "calendar,drive", redirect: "false" },
      cookie: cookieJar,
      redirect: (u) => u,
      headers: { host: "localhost:3000" },
    })) as { url: string; state: string };

    const authUrl = new URL(res.url);
    expect(authUrl.searchParams.get("include_granted_scopes")).toBe("true");
    const scopes = (authUrl.searchParams.get("scope") || "").split(/\s+/);
    expect(scopes).toContain("https://www.googleapis.com/auth/calendar");
    expect(scopes).toContain("https://www.googleapis.com/auth/calendar.events");
    expect(scopes).toContain(GOOGLE_DRIVE_FILE_SCOPE);
  });
});
