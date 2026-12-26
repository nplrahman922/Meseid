import { env } from "../../config/env";
import { createOAuthState, verifyOAuthState } from "../../lib/crypto";
import {
  signSession,
  verifySession,
  extractRawSessionToken,
  SESSION_COOKIE_NAME,
  getSessionCookieOptions,
} from "../../lib/session";
import { isSessionRevoked, revokeSession } from "../../lib/session-revocation";
import { getGoogleOAuthAdapter } from "../../adapters/oauth/google";
import { resolveRequestedGoogleFeatureScopes } from "./actions/verify-drive-scope.helper";
import {
  handleOAuthError,
  handleMissingOAuthParameters,
  handleInvalidOAuthState,
  handleTokenExchangeError,
  handleInvalidGoogleProfile,
  handleSuspendedLogin,
  handleDeletedLogin,
  logAuthSuccess,
  logLogout,
  successResponse,
} from "../../logs";
import {
  findUserByGoogleOrEmail,
  findOwnerByUserId,
  updateUserRoleAndGoogleSub,
  updateUserGoogleSubAndEmail,
  createAdminUser,
  provisionNewOwner,
  getMeOwnerDetails,
  upsertGoogleConnectionTokens,
  clearOnboardingOfferOnRelogin,
  type OwnerRecord,
} from "./auth.model";
import { withOwnerContext } from "../../db/client";

/**
 * Controller for GET /api/auth/google
 */
export async function googleAuthRedirectController({
  query,
  cookie,
  redirect,
  headers,
}: {
  query: { redirect?: string; returnUrl?: string; features?: string; scope?: string };
  cookie: Record<string, any>;
  redirect: (url: string) => any;
  headers: Record<string, string | undefined>;
}) {
  const rawHost = (headers as any)?.["x-forwarded-host"] || (headers as any)?.["host"] || "";
  let proto = (headers as any)?.["x-forwarded-proto"] || "http";
  if (rawHost.includes(".ts.net") || (headers as any)?.["x-forwarded-ssl"] === "on" || (headers as any)?.["front-end-https"] === "on") {
    proto = "https";
  }
  const host = rawHost;
  const requestOrigin = host ? `${proto}://${host}` : undefined;

  let effectiveRedirectUri = env.GOOGLE_REDIRECT_URI;
  let allowedFrontendHost = "";
  try {
    allowedFrontendHost = new URL(env.FRONTEND_URL).host;
  } catch {
    allowedFrontendHost = "";
  }
  const hostHostname = host.split(":")[0] || "";
  if (
    host &&
    (host.includes("tailf714eb.ts.net") ||
      hostHostname === "100.100.229.39" ||
      hostHostname === "localhost" ||
      (allowedFrontendHost && host === allowedFrontendHost))
  ) {
    effectiveRedirectUri = `${proto}://${host}/api/auth/google/callback`;
  }

  const state = createOAuthState({
    returnUrl: query.returnUrl || "/dashboard",
    origin: requestOrigin,
    redirectUri: effectiveRedirectUri,
  });

  cookie.oauth_state.set({
    value: state,
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600, // 10 minutes
  });

  let existingScopes: string[] | null = null;
  if (query.features || query.scope) {
    const rawCookie = cookie[SESSION_COOKIE_NAME]?.value;
    const activeSession =
      typeof rawCookie === "string" ? verifySession(rawCookie) : null;
    const isRevoked =
      typeof rawCookie === "string" && activeSession
        ? await isSessionRevoked(rawCookie, activeSession)
        : false;
    if (!isRevoked && activeSession?.role === "owner" && activeSession.ownerId && activeSession.userId) {
      try {
        existingScopes = await withOwnerContext(activeSession.ownerId, activeSession.userId, async (tx) => {
          const rows = await tx<{ scopes: string[]; status: string }[]>`
            SELECT scopes, status FROM google_connections
            WHERE owner_id = ${activeSession.ownerId}::uuid LIMIT 1;
          `;
          return rows[0]?.status === "connected" ? rows[0].scopes : null;
        });
      } catch {
        existingScopes = null;
      }
    }
  }

  const extraScopes = resolveRequestedGoogleFeatureScopes({
    features: query.features,
    scope: query.scope,
    existingScopes,
  });

  const adapter = getGoogleOAuthAdapter();
  const authUrl = adapter.getAuthorizationUrl(state, effectiveRedirectUri, extraScopes);

  if (query.redirect === "false") {
    return {
      url: authUrl,
      state,
    };
  }

  return redirect(authUrl);
}

/**
 * Controller for GET /api/auth/google/callback
 */
export async function googleAuthCallbackController({
  query,
  cookie,
  set,
  headers,
  redirect,
}: {
  query: { code?: string; state?: string; error?: string; redirect?: string };
  cookie: Record<string, any>;
  set: { status?: number | string };
  headers: Record<string, string | undefined>;
  redirect: (url: string) => any;
}) {
  const { code, state, error } = query;

  if (error) {
    return handleOAuthError(set, error);
  }

  if (!code || !state) {
    return handleMissingOAuthParameters(set);
  }

  const cookieState = cookie.oauth_state?.value;
  const verifiedState = verifyOAuthState(state);

  // Wajib cocok dengan cookie oauth_state untuk mencegah serangan Login CSRF
  if (!verifiedState || !cookieState || cookieState !== state) {
    return handleInvalidOAuthState(set);
  }

  cookie.oauth_state.remove();

  const customRedirectUri = (verifiedState as any)?.redirectUri;
  let tokens;
  let profile;
  try {
    const adapter = getGoogleOAuthAdapter();
    const exchanged = await adapter.exchangeCode(code, customRedirectUri);
    tokens = exchanged.tokens;
    profile = exchanged.profile;
  } catch (err: any) {
    return handleTokenExchangeError(set, err);
  }

  if (!profile || !profile.sub || !profile.email) {
    return handleInvalidGoogleProfile(set);
  }

  const normalizedEmail = (profile.email || "").toLowerCase().trim();
  const isAdmin = env.ADMIN_EMAILS.includes(normalizedEmail);
  const targetRole: "owner" | "admin" = isAdmin ? "admin" : "owner";

  const existingUser = await findUserByGoogleOrEmail(profile.sub, normalizedEmail);

  let userId: string;
  let userRole: "owner" | "admin" = targetRole;
  let ownerId: string | null = null;
  let isNewTenant = false;
  let existingOwner: OwnerRecord | null = null;

  let tokenUpsertError = false;
  let scopeDowngradeRejected = false;
  if (existingUser) {
    if (existingUser.status === "suspended") {
      return handleSuspendedLogin(set, existingUser.id, existingUser.email);
    }

    if (existingUser.status === "deleted") {
      return handleDeletedLogin(set, existingUser.id, existingUser.email);
    }

    userId = existingUser.id;

    if (existingUser.role !== targetRole) {
      await updateUserRoleAndGoogleSub(userId, targetRole, profile.sub);
      userRole = targetRole;
    } else if (existingUser.email !== profile.email) {
      await updateUserGoogleSubAndEmail(userId, profile.sub, profile.email);
      userRole = existingUser.role;
    } else {
      userRole = existingUser.role;
    }

    if (userRole === "owner") {
      existingOwner = await findOwnerByUserId(userId);

      if (existingOwner) {
        if (existingOwner.status === "suspended") {
          return handleSuspendedLogin(
            set,
            userId,
            profile.email,
            existingOwner.suspended_reason
          );
        }
        ownerId = existingOwner.id;

        if (existingOwner.onboarding_offer_pending) {
          try {
            await clearOnboardingOfferOnRelogin(existingOwner.id, userId);
          } catch (e: any) {
            console.error("[AUTH] Gagal membersihkan onboarding_offer_pending saat login ulang:", e?.message || e);
          }
        }

        // Upsert tokens and scopes for existing owner
        if (tokens) {
          try {
            await withOwnerContext(existingOwner.id, userId, async (tx) => {
              const upsertRes = await upsertGoogleConnectionTokens(tx, existingOwner!.id, tokens);
              if (upsertRes.downgradeRejected) {
                scopeDowngradeRejected = true;
              }
            });
          } catch (e: any) {
            tokenUpsertError = true;
            console.error("[AUTH] Gagal menyimpan Google connection tokens:", e?.message || e);
          }
        }
      }
    }
  } else if (isAdmin) {
    const newAdmin = await createAdminUser({
      googleSub: profile.sub,
      email: normalizedEmail,
    });
    userId = newAdmin.id;
    userRole = "admin";
  } else {
    isNewTenant = true;
    const provisioned = await provisionNewOwner({
      googleSub: profile.sub,
      email: profile.email,
      name: profile.name,
      tokens,
    });

    userId = provisioned.user.id;
    userRole = provisioned.user.role;
    ownerId = provisioned.owner.id;
  }

  const sessionToken = signSession({
    userId,
    ownerId,
    role: userRole,
    email: profile.email,
  });

  cookie[SESSION_COOKIE_NAME].set({
    value: sessionToken,
    ...getSessionCookieOptions(userRole),
  });

  logAuthSuccess(userId, profile.email, userRole, ownerId, isNewTenant);

  const rawStateReturnUrl = (verifiedState as any)?.returnUrl;
  const stateReturnUrl =
    typeof rawStateReturnUrl === "string" &&
    rawStateReturnUrl.startsWith("/") &&
    !rawStateReturnUrl.startsWith("//")
      ? rawStateReturnUrl
      : undefined;
  let redirectTo =
    userRole === "admin"
      ? "/dashboard-admin"
      : isNewTenant
        ? "/overview"
        : "/dashboard";

  const acceptHeader = (headers as any)?.accept || "";
  const isBrowserHtmlRequest = typeof acceptHeader === "string" && acceptHeader.includes("text/html");

  if (userRole === "owner") {
    if (!isNewTenant && stateReturnUrl && stateReturnUrl !== "/overview") {
      redirectTo = stateReturnUrl === "/jadwal" ? "/dashboard?tab=jadwal" : stateReturnUrl;
    }
    if (tokenUpsertError) {
      const sep = redirectTo.includes("?") ? "&" : "?";
      redirectTo = `${redirectTo}${sep}google_error=token_save_failed`;
    } else if (scopeDowngradeRejected) {
      const sep = redirectTo.includes("?") ? "&" : "?";
      redirectTo = `${redirectTo}${sep}google_error=scope_downgrade_prevented`;
    }
  }

  const targetOrigin = (verifiedState as any)?.origin || env.FRONTEND_URL;
  if (query.redirect === "true" || isBrowserHtmlRequest) {
    return redirect(`${targetOrigin}${redirectTo}`);
  }

  return {
    status: "ok",
    token: sessionToken,
    redirectTo,
    user: {
      id: userId,
      email: profile.email,
      role: userRole,
      ownerId,
    },
  };
}

/**
 * Controller for POST /api/auth/logout
 * Mencabut token sesi secara langsung di sisi server (Redis) dan menghapus cookie.
 */
export async function logoutController({
  cookie,
  headers,
}: {
  cookie: Record<string, any>;
  headers?: Record<string, string | undefined>;
}) {
  const cookieToken = cookie[SESSION_COOKIE_NAME]?.value;
  const rawToken = extractRawSessionToken(
    headers || {},
    typeof cookieToken === "string" ? cookieToken : undefined
  );
  if (rawToken) {
    const parsed = verifySession(rawToken);
    await revokeSession(rawToken, parsed);
  }

  cookie[SESSION_COOKIE_NAME]?.remove();
  logLogout();
  return successResponse(undefined, "Berhasil logout.");
}

/**
 * Controller for GET /api/auth/me
 */
export async function getMeController({
  user,
}: {
  user: { id: string; email: string; role: "owner" | "admin"; status: string };
}) {
  let ownerData = null;
  let subscriptionData = null;

  if (user.role === "owner") {
    const meDetails = await getMeOwnerDetails(user.id);
    ownerData = meDetails.owner;
    subscriptionData = meDetails.subscription;
  }

  return {
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      status: user.status,
    },
    owner: ownerData,
    subscription: subscriptionData,
  };
}
