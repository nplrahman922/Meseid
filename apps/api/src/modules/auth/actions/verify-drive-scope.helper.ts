import { hasCalendarScopeList } from "./verify-calendar-scope.helper";

export const GOOGLE_CALENDAR_SCOPES = [
  "https://www.googleapis.com/auth/calendar",
  "https://www.googleapis.com/auth/calendar.events",
] as const;

export const GOOGLE_DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const FULL_DRIVE_SCOPE = "https://www.googleapis.com/auth/drive";

export interface ScopeTransitionDecision {
  action: "upsert" | "preserve_sso" | "reject_downgrade";
  preservedCalendarToken: boolean;
  preservedDriveToken: boolean;
  missingScopes: string[];
}

/**
 * Memeriksa apakah daftar scope OAuth mencakup izin Google Drive berbasis prinsip least-privilege (`drive.file`).
 */
export function hasDriveFileScopeList(scopes?: string[] | null): boolean {
  if (!Array.isArray(scopes)) return false;
  return scopes.some(
    (s) => s === GOOGLE_DRIVE_FILE_SCOPE || s === FULL_DRIVE_SCOPE
  );
}

/**
 * Mengurai parameter `features` (mis. "calendar", "drive", "calendar,drive") dan `scope` menjadi daftar scope OAuth baku.
 */
export function resolveRequestedGoogleFeatureScopes(params: {
  features?: string;
  scope?: string;
  existingScopes?: string[] | null;
}): string[] {
  const rawFeatures = (params.features || "")
    .split(/[\s,]+/)
    .map((f) => f.trim().toLowerCase())
    .filter(Boolean);
  const rawScopeText = (params.scope || "").toLowerCase();

  const wantsCalendar = rawFeatures.includes("calendar") || rawScopeText.includes("calendar");
  const wantsDrive = rawFeatures.includes("drive") || rawScopeText.includes("drive.file");

  const collected: string[] = [];
  if (wantsCalendar) {
    collected.push(...GOOGLE_CALENDAR_SCOPES);
  }
  if (wantsDrive) {
    collected.push(GOOGLE_DRIVE_FILE_SCOPE);
  }

  // Jika user sedang meminta tambahan fitur (bukan login SSO polos), pertahankan fitur istimewa yg sudah aktif
  if ((wantsCalendar || wantsDrive) && Array.isArray(params.existingScopes)) {
    if (!wantsCalendar && hasCalendarScopeList(params.existingScopes)) {
      collected.push(...GOOGLE_CALENDAR_SCOPES);
    }
    if (!wantsDrive && hasDriveFileScopeList(params.existingScopes)) {
      collected.push(GOOGLE_DRIVE_FILE_SCOPE);
    }
  }

  return Array.from(new Set(collected));
}

/**
 * Menjaga aturan "Never Downgrade Scopes":
 * 1. Login SSO biasa tidak menimpa token Calendar/Drive yang sudah aktif.
 * 2. Re-auth fitur tidak boleh menurunkan/menghapus izin aktif sebelumnya secara diam-diam.
 */
export function evaluateGoogleScopeTransition(params: {
  existingScopes?: string[] | null;
  incomingScopes?: string[] | null;
  hasExistingToken: boolean;
  isExistingConnected: boolean;
}): ScopeTransitionDecision {
  const existingHasCalendar =
    params.isExistingConnected &&
    params.hasExistingToken &&
    hasCalendarScopeList(params.existingScopes);
  const existingHasDrive =
    params.isExistingConnected &&
    params.hasExistingToken &&
    hasDriveFileScopeList(params.existingScopes);

  const incomingHasCalendar = hasCalendarScopeList(params.incomingScopes);
  const incomingHasDrive = hasDriveFileScopeList(params.incomingScopes);

  if (!existingHasCalendar && !existingHasDrive) {
    return {
      action: "upsert",
      preservedCalendarToken: false,
      preservedDriveToken: false,
      missingScopes: [],
    };
  }

  if (!incomingHasCalendar && !incomingHasDrive) {
    return {
      action: "preserve_sso",
      preservedCalendarToken: existingHasCalendar,
      preservedDriveToken: existingHasDrive,
      missingScopes: [],
    };
  }

  const missingScopes: string[] = [];
  if (existingHasCalendar && !incomingHasCalendar) missingScopes.push("calendar");
  if (existingHasDrive && !incomingHasDrive) missingScopes.push("drive.file");

  if (missingScopes.length > 0) {
    return {
      action: "reject_downgrade",
      preservedCalendarToken: existingHasCalendar,
      preservedDriveToken: existingHasDrive,
      missingScopes,
    };
  }

  return {
    action: "upsert",
    preservedCalendarToken: false,
    preservedDriveToken: false,
    missingScopes: [],
  };
}
