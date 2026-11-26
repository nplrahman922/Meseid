import type { Tx } from "../../../db/client";
import type { WalletSnapshot } from "../billing.types";
import { syncWalletSnapshotAction } from "./sync-wallet.helper";

export interface AiAllowanceCheckResult {
  allowed: boolean;
  mustForceFreeModel: boolean;
  blockReason?:
    | "FREE_DAILY_QUOTA_EXHAUSTED"
    | "FREE_WEEKLY_QUOTA_EXHAUSTED"
    | "PRO_CREDIT_EXHAUSTED_FOR_PAID_CALL";
  blockReply?: string;
  wallet: WalletSnapshot;
}

/**
 * Pra-pemeriksaan jatah kredit AI sebelum memanggil model eksternal:
 * - Akun Pro Unlimited -> akses penuh tanpa batas saldo.
 * - Akun Pro Saldo > $0 -> diizinkan memakai model Pro & fitur berbayar.
 * - Akun Pro Saldo $0 -> dialihkan ke `nemotron-free` (`mustForceFreeModel: true`);
 *   panggilan AI gratis (`isPaidModel: false`) & MCP Pembukuan/Dokumen TETAP JALAN.
 * - Akun Gratis -> diperiksa kuota mingguan lalu kuota harian (kecuali `freeIsUnlimited = true`).
 */
export async function checkAiAllowanceAction(
  tx: Tx,
  ownerId: string,
  options?: { isPaidModel?: boolean; isOwner?: boolean }
): Promise<AiAllowanceCheckResult> {
  const wallet = await syncWalletSnapshotAction(tx, ownerId);

  if (wallet.isPro) {
    if (wallet.proIsUnlimited || wallet.totalProCreditUsd > 0) {
      return { allowed: true, mustForceFreeModel: false, wallet };
    }

    // Saldo Pro $0.00 -> tetap boleh jalan di nemotron-free (termasuk MCP!), hanya fitur paid-only (audio/paid model) yang ditahan
    if (options?.isPaidModel) {
      return {
        allowed: false,
        mustForceFreeModel: true,
        blockReason: "PRO_CREDIT_EXHAUSTED_FOR_PAID_CALL",
        blockReply:
          "Saldo kredit AI Paket Pro Anda saat ini $0.00. Bot otomatis dialihkan sementara ke model gratis (Nemotron) dan alat MCP Pembukuan & Dokumen tetap aktif. Silakan top-up kredit AI di menu Langganan untuk kembali menggunakan fitur berbayar / multimodal.",
        wallet,
      };
    }

    return { allowed: true, mustForceFreeModel: true, wallet };
  }

  // Akun Gratis (termasuk ex-Pro kedaluwarsa)
  if (wallet.freeIsUnlimited) {
    return { allowed: true, mustForceFreeModel: true, wallet };
  }

  if (wallet.freeWeeklyRemainingUsd <= 0) {
    const resetStr = wallet.freeWeeklyResetsAt
      ? new Date(wallet.freeWeeklyResetsAt).toLocaleString("id-ID", {
          weekday: "long",
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "Senin 00:00";

    return {
      allowed: false,
      mustForceFreeModel: true,
      blockReason: "FREE_WEEKLY_QUOTA_EXHAUSTED",
      blockReply: options?.isOwner
        ? `Mohon maaf Bos, kuota mingguan Paket Gratis ($${wallet.freeWeeklyLimitUsd.toFixed(4)}/minggu) telah habis dan akan direset otomatis pada ${resetStr}. Silakan upgrade ke Paket Pro di menu Langganan agar asisten & alat bisnis tetap aktif penuh.`
        : "Mohon maaf kak, batas layanan pesan otomatis minggu ini telah tercapai. Pesan kakak akan ditinjau langsung oleh admin toko ya kak. 🙏",
      wallet,
    };
  }

  if (wallet.freeDailyRemainingUsd <= 0) {
    const dailyResetStr = wallet.dailyResetsAt
      ? new Date(wallet.dailyResetsAt).toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
        })
      : "00:00";

    return {
      allowed: false,
      mustForceFreeModel: true,
      blockReason: "FREE_DAILY_QUOTA_EXHAUSTED",
      blockReply: options?.isOwner
        ? `Mohon maaf Bos, kuota harian Paket Gratis ($${wallet.freeDailyLimitUsd.toFixed(4)}/hari) telah tercapai dan akan reset otomatis pukul ${dailyResetStr}. Anda juga dapat upgrade ke Paket Pro di menu Langganan untuk kapasitas lebih lega.`
        : "Mohon maaf kak, batas layanan pesan otomatis hari ini telah tercapai. Pesan kakak akan ditinjau oleh admin toko ya kak. 🙏",
      wallet,
    };
  }

  return { allowed: true, mustForceFreeModel: true, wallet };
}
