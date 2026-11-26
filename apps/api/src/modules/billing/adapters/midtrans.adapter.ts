import crypto from "node:crypto";
import { env } from "../../../config/env";
import { BillingError } from "../billing.types";

export interface MidtransSnapPayload {
  orderId: string;
  grossAmountIdr: number;
  itemId: string;
  itemName: string;
  customerEmail: string;
  customerName: string;
  enabledPayments?: string[] | null;
  expiryMinutes?: number;
}

export interface MidtransSnapResponse {
  token: string;
  redirect_url: string;
}

export class MidtransAdapter {
  static isConfigured(serverKeyOverride?: string): boolean {
    return Boolean((serverKeyOverride ?? env.MIDTRANS_SERVER_KEY).trim());
  }

  static verifySignature(params: {
    orderId: string;
    statusCode: string;
    grossAmount: string;
    signatureKey: string;
    serverKey?: string;
    signatureSecretKey?: string;
  }): boolean {
    const verificationSecret = (
      params.signatureSecretKey ??
      params.serverKey ??
      (env.MIDTRANS_SIGNATURE_KEY || env.MIDTRANS_SERVER_KEY)
    ).trim();
    if (!verificationSecret || !params.signatureKey) return false;

    const raw = `${params.orderId}${params.statusCode}${params.grossAmount}${verificationSecret}`;
    const expectedHex = crypto.createHash("sha512").update(raw, "utf8").digest("hex");

    const a = Buffer.from(expectedHex.toLowerCase(), "utf8");
    const b = Buffer.from(String(params.signatureKey).trim().toLowerCase(), "utf8");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  static async createSnapTransaction(
    payload: MidtransSnapPayload,
    options?: { serverKey?: string; isProduction?: boolean; fetchFn?: typeof fetch }
  ): Promise<MidtransSnapResponse> {
    const serverKey = (options?.serverKey ?? env.MIDTRANS_SERVER_KEY).trim();
    if (!serverKey) {
      throw new BillingError(
        503,
        "PAYMENT_GATEWAY_NOT_CONFIGURED",
        "Gateway pembayaran Midtrans belum dikonfigurasi oleh admin server. Silakan hubungi pengelola."
      );
    }

    const isProd = options?.isProduction ?? env.MIDTRANS_IS_PRODUCTION;
    const baseUrl = isProd
      ? "https://app.midtrans.com/snap/v1/transactions"
      : "https://app.sandbox.midtrans.com/snap/v1/transactions";

    const authHeader = "Basic " + Buffer.from(`${serverKey}:`).toString("base64");
    const body: Record<string, any> = {
      transaction_details: {
        order_id: payload.orderId,
        gross_amount: Math.round(payload.grossAmountIdr),
      },
      item_details: [
        {
          id: payload.itemId,
          price: Math.round(payload.grossAmountIdr),
          quantity: 1,
          name: payload.itemName.slice(0, 50),
        },
      ],
      customer_details: {
        first_name: payload.customerName.slice(0, 64),
        email: payload.customerEmail,
      },
      expiry: {
        unit: "minute",
        duration: payload.expiryMinutes ?? 30,
      },
    };

    if (Array.isArray(payload.enabledPayments) && payload.enabledPayments.length > 0) {
      body.enabled_payments = payload.enabledPayments;
    }

    const fetchFn = options?.fetchFn || fetch;
    const res = await fetchFn(baseUrl, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: authHeader,
      },
      body: JSON.stringify(body),
    });

    const data = (await res.json().catch(() => ({}))) as any;
    if (!res.ok || !data?.token) {
      const msg = Array.isArray(data?.error_messages)
        ? data.error_messages.join("; ")
        : data?.status_message || `HTTP ${res.status}`;
      throw new BillingError(502, "MIDTRANS_ERROR", `Gagal membuat transaksi Midtrans: ${msg}`);
    }

    return {
      token: String(data.token),
      redirect_url: String(data.redirect_url || ""),
    };
  }

  static async getTransactionStatus(
    orderId: string,
    options?: { serverKey?: string; isProduction?: boolean; fetchFn?: typeof fetch }
  ): Promise<{
    order_id: string;
    status_code: string;
    gross_amount: string;
    transaction_status: string;
    fraud_status?: string;
    transaction_id?: string;
    payment_type?: string;
    signature_key?: string;
  } | null> {
    const serverKey = (options?.serverKey ?? env.MIDTRANS_SERVER_KEY).trim();
    if (!serverKey || !orderId) return null;

    const isProd = options?.isProduction ?? env.MIDTRANS_IS_PRODUCTION;
    const baseUrl = isProd ? "https://api.midtrans.com" : "https://api.sandbox.midtrans.com";
    const url = `${baseUrl}/v2/${encodeURIComponent(orderId)}/status`;

    const fetchFn = options?.fetchFn || fetch;
    const res = await fetchFn(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: "Basic " + Buffer.from(`${serverKey}:`).toString("base64"),
      },
    });

    if (res.status === 404) return null;
    const data = (await res.json().catch(() => null)) as any;
    if (!res.ok || !data || String(data.status_code) === "404") return null;
    if (!data.order_id || !data.transaction_status) return null;
    return data;
  }
}
