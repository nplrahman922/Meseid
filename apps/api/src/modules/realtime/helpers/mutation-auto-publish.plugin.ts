import { Elysia } from "elysia";
import type { AdminRealtimeDomain, OwnerRealtimeDomain } from "../realtime.types";
import { publishOwnerRealtimeEvent } from "../actions/publish-owner-event.action";
import { publishAdminRealtimeEvent } from "../actions/publish-admin-event.action";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function resolveNumericStatus(status: number | string | undefined): number {
  if (typeof status === "number") return status;
  if (typeof status === "string") {
    const parsed = Number(status);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 200;
}

function resolveOwnerDomainsFromPath(pathname: string): OwnerRealtimeDomain[] {
  if (pathname.startsWith("/api/owner/keuangan")) return ["keuangan", "dokumen", "beranda"];
  if (pathname.startsWith("/api/owner/dokumen") || pathname.startsWith("/api/owner/workspace")) {
    return ["dokumen", "keuangan", "beranda"];
  }
  if (pathname.startsWith("/api/owner/jadwal") || pathname.startsWith("/api/owner/bookings") || pathname.startsWith("/api/owner/google")) {
    return ["jadwal", "kanal", "beranda"];
  }
  if (pathname.startsWith("/api/owner/kb")) return ["kb", "beranda"];
  if (pathname.startsWith("/api/owner/personalisasi")) return ["persona"];
  if (pathname.startsWith("/api/owner/jam-operasional")) return ["jam-operasional", "beranda"];
  if (pathname.startsWith("/api/owner/followup")) return ["followup", "beranda"];
  if (pathname.startsWith("/api/owner/kanal") || pathname.startsWith("/api/bot/")) {
    return ["kanal", "beranda"];
  }
  if (pathname.startsWith("/api/owner/profile") || pathname.startsWith("/api/owner/onboarding")) {
    return ["pengaturan", "beranda", "auth"];
  }
  return [];
}

function resolveAdminDomainsFromPath(pathname: string): AdminRealtimeDomain[] {
  if (pathname.startsWith("/api/admin/ai") || pathname.startsWith("/api/admin/providers") || pathname.startsWith("/api/admin/presets")) {
    return ["admin-ai"];
  }
  if (pathname.startsWith("/api/admin/billing") || pathname.startsWith("/api/admin/pricing") || pathname.startsWith("/api/admin/payments")) {
    return ["admin-billing", "admin-owners", "admin-overview"];
  }
  if (pathname.startsWith("/api/admin/ops") || pathname.startsWith("/api/admin/moderation")) {
    return ["admin-ops", "admin-overview"];
  }
  if (pathname.startsWith("/api/admin/owners")) {
    return ["admin-governance", "admin-owners", "admin-overview"];
  }
  return ["admin-overview"];
}

/**
 * Plugin Elysia untuk otomatis mempublikasikan sinyal invalidasi real-time
 * setelah mutasi HTTP (`POST`/`PUT`/`PATCH`/`DELETE`) pada rute Owner/Bot berhasil.
 */
export const ownerMutationRealtimePlugin = new Elysia({
  name: "ownerMutationRealtimePlugin",
}).onAfterHandle({ as: "scoped" }, ({ request, set, owner }: any) => {
  if (!MUTATING_METHODS.has(request.method)) return;
  if (resolveNumericStatus(set?.status) >= 400) return;

  const ownerId = owner?.id;
  if (!ownerId) return;

  const pathname = new URL(request.url).pathname;
  if (pathname.endsWith("/simulate") || pathname.endsWith("/test")) return;

  const domains = resolveOwnerDomainsFromPath(pathname);
  if (domains.length > 0) {
    publishOwnerRealtimeEvent(ownerId, domains, `http:${request.method}:${pathname}`);
  }
  if (pathname.startsWith("/api/bot/") || pathname.startsWith("/api/owner/kanal")) {
    publishAdminRealtimeEvent(["admin-ops", "admin-owners"], "owner_channel_mutation");
  }
});

/**
 * Plugin Elysia untuk otomatis mempublikasikan sinyal invalidasi real-time
 * setelah mutasi HTTP pada rute Admin berhasil.
 */
export const adminMutationRealtimePlugin = new Elysia({
  name: "adminMutationRealtimePlugin",
}).onAfterHandle({ as: "scoped" }, ({ request, set }: any) => {
  if (!MUTATING_METHODS.has(request.method)) return;
  if (resolveNumericStatus(set?.status) >= 400) return;

  const pathname = new URL(request.url).pathname;
  const domains = resolveAdminDomainsFromPath(pathname);
  if (domains.length > 0) {
    publishAdminRealtimeEvent(domains, `http:${request.method}:${pathname}`);
  }
});
