import { Elysia } from "elysia";
import {
  verifySession,
  extractRawSessionToken,
  SESSION_COOKIE_NAME,
  SessionPayload,
} from "../lib/session";
import { isSessionRevoked } from "../lib/session-revocation";
import { withOwnerContext, withAdminContext, Tx } from "../db/client";
import { findUserById, findOwnerByUserId } from "../modules/auth";

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: "owner" | "admin";
  status: string;
}

export interface AuthenticatedOwner {
  id: string;
  userId: string;
  businessName: string;
  businessType: string;
  timezone: string;
  status: string;
  suspendedReason?: string | null;
}

/**
 * Extracts and verifies the session token synchronously (signature & expiry).
 */
export function extractSessionFromRequest(
  headers: Record<string, string | undefined>,
  cookieToken?: string
): SessionPayload | null {
  const token = extractRawSessionToken(headers, cookieToken);
  if (!token) return null;
  return verifySession(token);
}

/**
 * Elysia plugin for session extraction + server-side Redis revocation check across all routes
 */
export const sessionPlugin = new Elysia({ name: "sessionPlugin" })
  .derive({ as: "global" }, async ({ headers, cookie }) => {
    const cookieToken = cookie[SESSION_COOKIE_NAME]?.value;
    const rawToken = extractRawSessionToken(
      headers as Record<string, string | undefined>,
      typeof cookieToken === "string" ? cookieToken : undefined
    );
    if (!rawToken) return { session: null as SessionPayload | null };

    const session = verifySession(rawToken);
    if (!session) return { session: null as SessionPayload | null };

    const revoked = await isSessionRevoked(rawToken, session);
    return { session: revoked ? null : session };
  });

/**
 * Guard for any authenticated user (Owner or Admin).
 * Validates against the live database using meseid_system_ctx.
 */
export const requireAuth = new Elysia({ name: "requireAuth" })
  .use(sessionPlugin)
  .onBeforeHandle({ as: "global" }, async ({ session, set }) => {
    if (!session) {
      set.status = 401;
      return {
        error: "UNAUTHORIZED",
        message: "Sesi tidak valid atau telah kedaluwarsa. Silakan login kembali.",
      };
    }

    const userRow = await findUserById(session.userId);

    if (!userRow) {
      set.status = 401;
      return {
        error: "UNAUTHORIZED",
        message: "Pengguna tidak ditemukan.",
      };
    }

    if (userRow.status === "suspended") {
      set.status = 403;
      return {
        error: "ACCOUNT_SUSPENDED",
        message: "Akun Anda sedang ditangguhkan.",
      };
    }

    if (userRow.status === "deleted") {
      set.status = 401;
      return {
        error: "UNAUTHORIZED",
        message: "Akun ini telah dihapus.",
      };
    }
  })
  .derive({ as: "global" }, async ({ session }) => {
    if (!session) return { user: null as unknown as AuthenticatedUser };
    const userRow = await findUserById(session.userId);
    return {
      user: userRow
        ? {
            id: userRow.id,
            email: userRow.email,
            role: userRow.role,
            status: userRow.status,
          }
        : (null as unknown as AuthenticatedUser),
    };
  });

/**
 * Guard for Owner-only routes (SRS NFR-04.2, FR-50.2, TC-17).
 * Verifies owner status and provides `runOwnerTx` helper.
 */
export const requireOwner = new Elysia({ name: "requireOwner" })
  .use(sessionPlugin)
  .onBeforeHandle({ as: "global" }, async ({ session, set }) => {
    if (!session) {
      set.status = 401;
      return {
        error: "UNAUTHORIZED",
        message: "Sesi tidak valid atau telah kedaluwarsa. Silakan login kembali.",
      };
    }

    const userRow = await findUserById(session.userId);

    if (!userRow) {
      set.status = 401;
      return {
        error: "UNAUTHORIZED",
        message: "Pengguna tidak ditemukan.",
      };
    }

    if (userRow.status === "suspended") {
      set.status = 403;
      return {
        error: "ACCOUNT_SUSPENDED",
        message: "Akun Anda sedang ditangguhkan.",
      };
    }

    if (session.role !== "owner") {
      set.status = 403;
      return {
        error: "FORBIDDEN",
        message: "Akses ditolak. Rute ini hanya dapat diakses oleh Pemilik Usaha (Owner).",
      };
    }

    const ownerRow = await findOwnerByUserId(session.userId);

    if (!ownerRow) {
      set.status = 404;
      return {
        error: "NOT_FOUND",
        message: "Profil bisnis pemilik belum terdaftar.",
      };
    }

    if (ownerRow.status === "suspended") {
      set.status = 403;
      return {
        error: "ACCOUNT_SUSPENDED",
        message: "Akun Anda sedang ditangguhkan.",
        reason: ownerRow.suspended_reason,
      };
    }
  })
  .derive({ as: "global" }, async ({ session }) => {
    if (!session || session.role !== "owner") {
      return {
        user: null as unknown as AuthenticatedUser,
        owner: null as unknown as AuthenticatedOwner,
        runOwnerTx: null as unknown as <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>,
      };
    }

    const userRow = await findUserById(session.userId);
    const ownerRow = await findOwnerByUserId(session.userId);

    if (!userRow || !ownerRow) {
      return {
        user: null as unknown as AuthenticatedUser,
        owner: null as unknown as AuthenticatedOwner,
        runOwnerTx: null as unknown as <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>,
      };
    }

    const owner: AuthenticatedOwner = {
      id: ownerRow.id,
      userId: ownerRow.user_id,
      businessName: ownerRow.business_name,
      businessType: ownerRow.business_type,
      timezone: ownerRow.timezone,
      status: ownerRow.status,
      suspendedReason: ownerRow.suspended_reason,
    };

    const runOwnerTx = <T>(fn: (tx: Tx) => Promise<T>) =>
      withOwnerContext(owner.id, session.userId, fn);

    return { user: userRow, owner, runOwnerTx };
  });

/**
 * Guard for Admin-only routes (SRS NFR-04.3, TC-16).
 * Immediately rejects non-admin users (such as owners) with 403.
 */
export const requireAdmin = new Elysia({ name: "requireAdmin" })
  .use(sessionPlugin)
  .onBeforeHandle({ as: "global" }, async ({ session, set }) => {
    if (!session) {
      set.status = 401;
      return {
        error: "UNAUTHORIZED",
        message: "Sesi tidak valid atau telah kedaluwarsa. Silakan login kembali.",
      };
    }

    if (session.role === "owner" || session.role !== "admin") {
      set.status = 403;
      return {
        error: "FORBIDDEN",
        message: "Akses ditolak. Halaman ini khusus Admin Sistem.",
      };
    }

    const userRow = await findUserById(session.userId);

    if (!userRow) {
      set.status = 401;
      return {
        error: "UNAUTHORIZED",
        message: "Pengguna tidak ditemukan.",
      };
    }

    if (userRow.status === "suspended") {
      set.status = 403;
      return {
        error: "ACCOUNT_SUSPENDED",
        message: "Akun Anda sedang ditangguhkan.",
      };
    }
  })
  .derive({ as: "global" }, ({ session }) => {
    if (!session || session.role !== "admin") {
      return {
        runAdminTx: null as unknown as <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>,
      };
    }
    const runAdminTx = <T>(fn: (tx: Tx) => Promise<T>) =>
      withAdminContext(session.userId, fn);

    return { runAdminTx };
  });

