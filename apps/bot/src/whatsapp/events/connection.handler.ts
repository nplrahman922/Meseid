import qrcode from 'qrcode-terminal';
import type { WhatsAppSessionEntry } from '../session/session.types';
import {
  ReconnectCoordinator,
  classifyDisconnectDecision,
} from '../session/reconnect-coordinator';
import { invalidateWaVersionCache } from '../session/wa-version.resolver';
import { validateConnectionConflict } from './connection-conflict.validator';
import { GroupDiscoveryHandler } from './group-discovery.handler';
import { sendWhatsAppSecurityAlert } from '../dispatch/security-alert.sender';
import { apiClient } from '../models/api.client';
import {
  whatsappLogger,
  logWhatsAppConnected,
  logWhatsAppDisconnected,
  logWhatsAppQrGenerated,
  logWhatsAppError,
} from '../../logs';

export interface ConnectionHandlerOptions {
  onReconnect: (sessionId: string) => Promise<void>;
  isShuttingDown: () => boolean;
  reconnectCoordinator?: ReconnectCoordinator;
  onVersionRejected?: (statusCode: number) => void;
}

function resolveOwnerIdFromSession(sessionId: string, configOwnerId?: string): string | undefined {
  return (
    configOwnerId ||
    (sessionId.startsWith('owner_')
      ? sessionId.replace(/^owner_/, '').replace(/_/g, '-')
      : undefined)
  );
}

export class ConnectionEventHandler {
  /**
   * Mengikat event listener 'connection.update' pada Baileys socket.
   */
  static attach(
    entry: WhatsAppSessionEntry,
    disconnectReason: any,
    options: ConnectionHandlerOptions
  ): void {
    const { sock, sessionId, config } = entry;
    const coordinator = options.reconnectCoordinator ?? new ReconnectCoordinator();

    sock.ev.on('connection.update', (update) => {
      if (entry.isDestroyed) return;

      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        const wasRegistered = Boolean(entry.isRegistered || entry.phoneNumber);
        entry.qr = qr;
        entry.status = 'qr_ready';
        entry.isRegistered = false;
        entry.phoneNumber = undefined;
        if (entry.reconnectTimer) {
          clearTimeout(entry.reconnectTimer);
          entry.reconnectTimer = undefined;
        }
        logWhatsAppQrGenerated(sessionId);

        if (wasRegistered) {
          whatsappLogger.warn(
            `Sesi terdaftar '${sessionId}' menerima event QR baru dari server WhatsApp (kemungkinan unpair dari HP). Sinkronkan status disconnected tanpa menghapus kunci soket QR.`
          );
          apiClient
            .notifyWhatsAppLoggedOut(sessionId, resolveOwnerIdFromSession(sessionId, config.ownerId))
            .catch((err) => {
              whatsappLogger.warn(`Peringatan sinkronisasi QR revoke ke API: ${err.message}`);
            });
        }

        if (config.printQRInTerminal) {
          console.log('\n======================================================');
          console.log(`📱 SCAN QR CODE WHATSAPP (Sesi: ${sessionId})`);
          console.log('======================================================\n');
          qrcode.generate(qr, { small: true });
          console.log(`\nAtau buka di browser: http://localhost:${process.env.PORT || 3001}/whatsapp/qr/${sessionId}\n`);
        }
      }

      if (connection === 'open') {
        const rawId = sock.user?.id;
        const phone = rawId ? rawId.replace(/:\d+@.*$/, '').replace(/@.*$/, '') : undefined;
        entry.phoneNumber = phone;

        if (phone) {
          const resolvedOwnerId =
            config.ownerId ||
            (sessionId.startsWith('owner_')
              ? sessionId.replace(/^owner_/, '').replace(/_/g, '-')
              : undefined);

          // Lakukan validasi anti-duplikasi kepemilikan nomor
          validateConnectionConflict(phone, sessionId, resolvedOwnerId)
            .then(async (validation) => {
              if (validation.isConflict) {
                whatsappLogger.warn(
                  `Menolak koneksi WhatsApp sesi '${sessionId}' karena nomor '${phone}' sudah terdaftar pada akun lain.`
                );

                // 1. Kirim notifikasi peringatan keamanan langsung ke nomor WhatsApp tersebut
                await sendWhatsAppSecurityAlert(sock, phone).catch(() => {});

                // Berikan jeda 1.5 detik agar pesan terkirim keluar sebelum socket ditutup
                await new Promise((resolve) => setTimeout(resolve, 1500));

                // 2. Set status menjadi conflict (Opsi B: tahan pada status conflict)
                entry.status = 'conflict';
                entry.conflictReason = validation.reason;
                entry.qr = undefined;

                // 3. Putuskan koneksi soket & bersihkan sesi sementara di Redis
                try {
                  await sock.logout();
                } catch {
                  sock.end(undefined);
                }

                if (entry.clearSession) {
                  await entry.clearSession().catch(() => {});
                }
                return;
              }

              // Jika bukan konflik, aktifkan status open secara normal
              entry.status = 'open';
              entry.isRegistered = true;
              entry.qr = undefined;
              entry.reconnectAttempts = 0;
              entry.lastConnectedAt = Date.now();
              entry.lastDisconnectReason = undefined;
              logWhatsAppConnected(sessionId, phone);
              GroupDiscoveryHandler.scheduleInitialSync(entry);
            })
            .catch((err) => {
              whatsappLogger.error(
                `Peringatan saat validasi konflik WhatsApp: ${err.message}`,
                err
              );
              entry.status = 'open';
              entry.isRegistered = true;
              entry.qr = undefined;
              entry.reconnectAttempts = 0;
              entry.lastConnectedAt = Date.now();
              entry.lastDisconnectReason = undefined;
              logWhatsAppConnected(sessionId, phone);
              // Jadwalkan retry sinkronisasi status connected ke API jika API sempat restart
              setTimeout(() => {
                if (entry.isDestroyed || entry.status !== 'open') return;
                validateConnectionConflict(phone, sessionId, resolvedOwnerId)
                  .then(() => GroupDiscoveryHandler.syncAllParticipating(entry))
                  .catch(() => {});
              }, 5000);
            });
        } else {
          entry.status = 'open';
          entry.isRegistered = true;
          entry.qr = undefined;
          entry.reconnectAttempts = 0;
          entry.lastConnectedAt = Date.now();
          entry.lastDisconnectReason = undefined;
          logWhatsAppConnected(sessionId, phone);
          GroupDiscoveryHandler.scheduleInitialSync(entry);
        }
      } else if (connection === 'close') {
        if (entry.isDestroyed) return;

        const err = lastDisconnect?.error as any;
        const statusCode = err?.output?.statusCode || err?.status || err?.code;
        if (statusCode === 405) {
          if (options.onVersionRejected) {
            options.onVersionRejected(statusCode);
          } else {
            invalidateWaVersionCache(`disconnect 405 pada sesi ${sessionId}`);
          }
        }
        const decision = classifyDisconnectDecision(entry, statusCode, disconnectReason);
        entry.lastDisconnectReason = decision.reasonText;

        if (decision.action === 'halt_conflict') {
          whatsappLogger.info(`Koneksi sesi '${sessionId}' ditutup karena terdeteksi konflik.`);
          return;
        }

        if (decision.action === 'logged_out') {
          entry.status = 'logged_out';
          entry.isRegistered = false;
          entry.qr = undefined;
          if (entry.reconnectTimer) {
            clearTimeout(entry.reconnectTimer);
            entry.reconnectTimer = undefined;
          }

          logWhatsAppDisconnected(sessionId, decision.reasonText);

          if (entry.clearSession) {
            entry.clearSession().catch((clearErr) => {
              whatsappLogger.warn(`Gagal membersihkan sesi saat logout: ${clearErr.message}`);
            });
          }

          apiClient
            .notifyWhatsAppLoggedOut(sessionId, resolveOwnerIdFromSession(sessionId, config.ownerId))
            .catch((notifyErr) => {
              whatsappLogger.warn(`Peringatan saat sinkronisasi logout ke API: ${notifyErr.message}`);
            });
          return;
        }

        if (decision.action === 'hold_qr') {
          entry.status = 'close';
          entry.qr = undefined;
          whatsappLogger.info(
            `Sesi '${sessionId}' dalam mode QR ditutup (${statusCode || 'manual/timeout'}). Menahan auto-reconnect agar QR Code stabil dan tidak looping.`
          );
          return;
        }

        if (decision.action === 'immediate_reconnect') {
          whatsappLogger.info(
            `Sesi '${sessionId}' meminta restart setelah pemindaian QR (kode 515). Menghubungkan ulang segera untuk menyelesaikan otentikasi...`
          );
          coordinator.schedule(entry, 'immediate_reconnect', {
            isShuttingDown: options.isShuttingDown,
            onReconnect: options.onReconnect,
            onError: (sId, recErr) =>
              logWhatsAppError(sId, `Gagal reconnect setelah scan: ${recErr.message}`, recErr),
          });
          return;
        }

        entry.status = 'close';
        logWhatsAppDisconnected(sessionId, decision.reasonText);
        coordinator.schedule(entry, decision.action, {
          isShuttingDown: options.isShuttingDown,
          onReconnect: options.onReconnect,
          onError: (sId, recErr) =>
            logWhatsAppError(sId, `Gagal reconnect: ${recErr.message}`, recErr),
        });
      }
    });
  }
}
