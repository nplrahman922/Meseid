export type OwnerRealtimeDomain =
  | "beranda"
  | "kanal"
  | "kb"
  | "persona"
  | "jam-operasional"
  | "followup"
  | "keuangan"
  | "dokumen"
  | "jadwal"
  | "langganan"
  | "pengaturan"
  | "auth";

export type AdminRealtimeDomain =
  | "admin-overview"
  | "admin-owners"
  | "admin-tokens"
  | "admin-ai"
  | "admin-billing"
  | "admin-ops"
  | "admin-governance";

export type RealtimeDomain = OwnerRealtimeDomain | AdminRealtimeDomain;

/**
 * Payload invalidasi real-time bersifat Zero-PII:
 * Hanya berisi daftar domain yang berubah, alasan ringkas, dan timestamp.
 * Dilarang keras menyertakan isi pesan, nomor HP, atau angka transaksi.
 */
export interface RealtimeInvalidationEvent {
  scope: "owner" | "admin";
  domains: RealtimeDomain[];
  reason?: string;
  ts: number;
}

export interface InternalRealtimeMessage extends RealtimeInvalidationEvent {
  channelKey: string;
  originId: string;
}
