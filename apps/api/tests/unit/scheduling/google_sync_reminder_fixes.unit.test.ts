import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { upsertGoogleConnectionTokensAction } from "../../../src/modules/auth/actions/upsert-google-connection.action";
import {
  classifyGoogleCalendarHttpError,
  hasCalendarScopeList,
  isGoogleScopeInsufficientError,
} from "../../../src/modules/auth/actions/verify-calendar-scope.helper";
import { resolveReminderTargetsAction } from "../../../src/modules/owner/jadwal/actions/resolve-reminder-targets.action";

describe("Google Sync, OAuth Scope Guard & Reminder Targets", () => {
  it("Skema security memberikan GRANT SELECT, UPDATE dan RLS policy google_connections untuk meseid_system_ctx", () => {
    const sqlPath = path.resolve(
      import.meta.dir,
      "../../../src/db/schema/06_security/01_tenancy_and_finance_rls.sql"
    );
    const sqlText = fs.readFileSync(sqlPath, "utf8");
    expect(sqlText).toContain("GRANT SELECT, UPDATE ON google_connections TO meseid_system_ctx");
    expect(sqlText).toContain("system_ctx_google_connections_select");
    expect(sqlText).toContain("system_ctx_google_connections_update");
  });

  it("Login SSO biasa (tanpa scope Calendar) tidak menimpa token Google Calendar yang sudah aktif", async () => {
    let executedUpdate = false;
    const tx: any = async (strings: TemplateStringsArray) => {
      const sql = strings.join(" ? ").replace(/\s+/g, " ");
      if (sql.includes("FROM google_connections")) {
        return [
          {
            status: "connected",
            scopes: [
              "openid",
              "https://www.googleapis.com/auth/userinfo.email",
              "https://www.googleapis.com/auth/calendar",
              "https://www.googleapis.com/auth/calendar.events",
            ],
            has_token: true,
          },
        ];
      }
      if (sql.includes("INSERT INTO google_connections")) {
        executedUpdate = true;
      }
      return [];
    };

    const res = await upsertGoogleConnectionTokensAction(tx, "owner-123", {
      access_token: "sso-only-access",
      refresh_token: "sso-only-refresh",
      scope: "openid https://www.googleapis.com/auth/userinfo.email",
      expires_in: 3600,
    });

    expect(res.preservedCalendarToken).toBe(true);
    expect(executedUpdate).toBe(false);
  });

  it("OAuth dengan scope Calendar tetap memperbarui token dan mengganti scopes secara akurat", async () => {
    let capturedScopes: string[] = [];
    const tx: any = async (strings: TemplateStringsArray, ...values: any[]) => {
      const sql = strings.join(" ? ").replace(/\s+/g, " ");
      if (sql.includes("FROM google_connections")) {
        return [
          {
            status: "connected",
            scopes: ["openid", "https://www.googleapis.com/auth/userinfo.email"],
            has_token: true,
          },
        ];
      }
      if (sql.includes("INSERT INTO google_connections")) {
        capturedScopes = values[4] as string[];
      }
      return [];
    };

    const res = await upsertGoogleConnectionTokensAction(tx, "owner-123", {
      access_token: "cal-access",
      refresh_token: "cal-refresh",
      scope:
        "openid https://www.googleapis.com/auth/calendar https://www.googleapis.com/auth/calendar.events",
      expires_in: 3600,
    });

    expect(res.preservedCalendarToken).toBe(false);
    expect(hasCalendarScopeList(capturedScopes)).toBe(true);
  });

  it("Mengklasifikasikan HTTP 403 ACCESS_TOKEN_SCOPE_INSUFFICIENT menjadi NO_SCOPE", () => {
    const body = JSON.stringify({
      error: {
        code: 403,
        status: "PERMISSION_DENIED",
        details: [{ reason: "ACCESS_TOKEN_SCOPE_INSUFFICIENT" }],
      },
    });
    expect(isGoogleScopeInsufficientError(403, body)).toBe(true);
    expect(classifyGoogleCalendarHttpError(403, body)).toBe("NO_SCOPE");
    expect(classifyGoogleCalendarHttpError(401, "unauthorized")).toBe("TOKEN_INVALID");
  });

  it("resolveReminderTargetsAction menggunakan kolom valid (target_id, status='active') dan menyelesaikan WA & Telegram", async () => {
    let seenRulesSql = "";
    const tx: any = async (strings: TemplateStringsArray) => {
      const sql = strings.join(" ? ").replace(/\s+/g, " ").trim();
      if (sql.includes("SELECT phone FROM owners")) return [{ phone: "+6281385266775" }];
      if (sql.includes("SELECT allowed_contacts FROM bot_configs")) return [{ allowed_contacts: [] }];
      if (sql.includes("FROM channel_connections")) {
        return [
          {
            channel: "whatsapp",
            external_account_id: "6281522849183",
            session_ref: "owner_ce24e317_125f_46b5_9b19_2ebcd3b4827d",
            status: "connected",
          },
          {
            channel: "telegram",
            external_account_id: "8655389335:TOKEN",
            session_ref: null,
            status: "connected",
          },
        ];
      }
      if (sql.includes("FROM channel_access_rules")) {
        seenRulesSql = sql;
        return [{ target_id: "5975067348" }];
      }
      return [];
    };

    const resolved = await resolveReminderTargetsAction(
      tx,
      "ce24e317-125f-46b5-9b19-2ebcd3b4827d",
      "both"
    );

    expect(seenRulesSql).toContain("target_id");
    expect(seenRulesSql).toContain("status = 'active'");
    expect(seenRulesSql).not.toContain("external_user_id");
    expect(seenRulesSql).not.toContain("rule_type");
    expect(seenRulesSql).not.toContain("is_active");
    expect(resolved.targets).toHaveLength(2);
    expect(resolved.targets[0]?.channel).toBe("whatsapp");
    expect(resolved.targets[0]?.recipient).toBe("6281385266775");
    expect(resolved.targets[1]?.channel).toBe("telegram");
    expect(resolved.targets[1]?.recipient).toBe("5975067348");
  });
});
