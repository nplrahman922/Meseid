export type GeneralDocTemplateKey = "invoice" | "quotation" | "receipt";

export interface GeneralDocLineItem {
  name: string;
  qty: number;
  unit?: string;
  unitPrice: number;
  total: number;
}

export interface GeneralDocParty {
  name: string;
  company?: string;
  phone?: string;
  address?: string;
  email?: string;
}

export interface GeneralDocSnapshot {
  templateKey: GeneralDocTemplateKey;
  docNumber: string;
  issueDate: string;
  dueDate?: string;
  currency: "IDR";
  issuer: {
    businessName: string;
    address?: string;
    phone?: string;
    email?: string;
  };
  recipient: GeneralDocParty;
  items: GeneralDocLineItem[];
  discount: number;
  taxRatePercent: number;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  paymentStatus: "unpaid" | "partial" | "paid";
  paymentMethod?: string;
  notes?: string;
}

export interface SnapshotDiffEntry {
  path: string;
  before: unknown;
  after: unknown;
}

const VALID_TEMPLATES = new Set<GeneralDocTemplateKey>(["invoice", "quotation", "receipt"]);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const PREFIX_BY_TEMPLATE: Record<GeneralDocTemplateKey, string> = {
  invoice: "INV",
  quotation: "QUO",
  receipt: "KWT",
};

export function assertValidTemplateKey(value: string): GeneralDocTemplateKey {
  if (!VALID_TEMPLATES.has(value as GeneralDocTemplateKey)) {
    throw new Error(`Template dokumen '${value}' tidak didukung (gunakan: invoice, quotation, receipt).`);
  }
  return value as GeneralDocTemplateKey;
}

function resolveRecipientName(fields: Record<string, any>): string {
  const direct = typeof fields.recipient === "string" ? fields.recipient : fields.recipient?.name;
  return String(
    direct ||
      fields.recipientName ||
      fields.payerName ||
      fields.clientName ||
      fields.customerName ||
      fields.buyerName ||
      fields.namaPenerima ||
      fields.namaPembayar ||
      fields.namaKlien ||
      ""
  ).trim();
}

function resolveRawItems(fields: Record<string, any>): any {
  if (Array.isArray(fields.items) && fields.items.length > 0) return fields.items;
  const fallbackName = String(
    fields.itemName || fields.serviceName || fields.service || fields.description || fields.rincian || ""
  ).trim();
  const fallbackPrice = Number(
    fields.unitPrice ?? fields.price ?? fields.amount ?? fields.totalAmount ?? fields.nominal ?? 0
  );
  if (fallbackName || fallbackPrice > 0) {
    return [
      {
        name: fallbackName,
        qty: Number(fields.qty ?? fields.quantity ?? 1) || 1,
        unit: fields.unit,
        unitPrice: fallbackPrice,
      },
    ];
  }
  return fields.items;
}

function normalizeItems(rawItems: any): GeneralDocLineItem[] {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new Error("Rincian layanan/barang dan nominal pembayaran wajib diisi.");
  }
  return rawItems.map((raw, idx) => {
    const name = String(raw?.name || raw?.title || raw?.description || raw?.service || "").trim();
    if (!name) throw new Error(`Nama item/layanan ke-${idx + 1} wajib diisi.`);
    const qty = Number(raw?.qty ?? raw?.quantity ?? 1);
    const unitPrice = Number(raw?.unitPrice ?? raw?.unit_price ?? raw?.price ?? raw?.amount ?? 0);
    if (!Number.isFinite(qty) || qty <= 0) throw new Error(`Qty item '${name}' harus > 0.`);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new Error(`Harga item '${name}' tidak valid.`);
    const total = Math.round(qty * unitPrice);
    return {
      name,
      qty,
      ...(raw?.unit ? { unit: String(raw.unit).trim() } : {}),
      unitPrice: Math.round(unitPrice),
      total,
    };
  });
}

function recomputeTotals(snapshot: GeneralDocSnapshot): GeneralDocSnapshot {
  const items = normalizeItems(snapshot.items);
  const subtotal = items.reduce((sum, item) => sum + item.total, 0);
  const discount = Math.max(0, Math.round(Number(snapshot.discount || 0)));
  const taxRatePercent = Math.max(0, Math.min(100, Number(snapshot.taxRatePercent || 0)));
  const taxable = Math.max(0, subtotal - discount);
  const taxAmount = Math.round((taxable * taxRatePercent) / 100);
  const totalAmount = taxable + taxAmount;
  return {
    ...snapshot,
    items,
    discount,
    taxRatePercent,
    subtotal,
    taxAmount,
    totalAmount,
  };
}

/**
 * Membangun Canonical JSON Snapshot awal (v1) untuk dokumen bisnis terstruktur.
 */
export function buildCanonicalSnapshot(
  templateKeyRaw: string,
  fields: Record<string, any>,
  defaultBusinessName: string
): GeneralDocSnapshot {
  const templateKey = assertValidTemplateKey(templateKeyRaw);
  const today = new Date().toISOString().slice(0, 10);
  const issueDate = String(fields.issueDate || fields.paymentDate || today).trim();
  if (!ISO_DATE_RE.test(issueDate)) {
    throw new Error("Format tanggal terbit/pembayaran wajib YYYY-MM-DD.");
  }
  const dueDate = fields.dueDate ? String(fields.dueDate).trim() : undefined;
  if (dueDate && !ISO_DATE_RE.test(dueDate)) {
    throw new Error("Format tanggal jatuh tempo wajib YYYY-MM-DD.");
  }

  const recipientName = resolveRecipientName(fields);
  const rawItems = resolveRawItems(fields);
  const missingFields: string[] = [];
  if (!recipientName) {
    missingFields.push("Nama Pembayar / Penerima");
  }
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    missingFields.push("Rincian Layanan / Barang & Nominal");
  }
  if (missingFields.length > 0) {
    throw new Error(`Data berikut masih wajib dilengkapi: ${missingFields.join(", ")}.`);
  }

  const docNumber =
    String(fields.docNumber || "").trim() ||
    `${PREFIX_BY_TEMPLATE[templateKey]}-${issueDate.replace(/-/g, "").slice(2)}-${Math.floor(100 + Math.random() * 900)}`;

  const paymentStatus =
    fields.paymentStatus === "paid" || fields.paymentStatus === "partial" || fields.paymentStatus === "unpaid"
      ? fields.paymentStatus
      : templateKey === "receipt"
        ? "paid"
        : "unpaid";

  const base: GeneralDocSnapshot = {
    templateKey,
    docNumber,
    issueDate,
    ...(dueDate ? { dueDate } : {}),
    currency: "IDR",
    issuer: {
      businessName: String(fields.issuer?.businessName || defaultBusinessName || "Bisnis Saya").trim(),
      ...(fields.issuer?.address ? { address: String(fields.issuer.address).trim() } : {}),
      ...(fields.issuer?.phone ? { phone: String(fields.issuer.phone).trim() } : {}),
      ...(fields.issuer?.email ? { email: String(fields.issuer.email).trim() } : {}),
    },
    recipient: {
      name: recipientName,
      ...(fields.recipient?.company ? { company: String(fields.recipient.company).trim() } : {}),
      ...(fields.recipient?.phone || fields.recipientPhone
        ? { phone: String(fields.recipient?.phone || fields.recipientPhone).trim() }
        : {}),
      ...(fields.recipient?.address || fields.recipientAddress
        ? { address: String(fields.recipient?.address || fields.recipientAddress).trim() }
        : {}),
      ...(fields.recipient?.email ? { email: String(fields.recipient.email).trim() } : {}),
    },
    items: rawItems,
    discount: Number(fields.discount ?? 0),
    taxRatePercent: Number(fields.taxRatePercent ?? 0),
    subtotal: 0,
    taxAmount: 0,
    totalAmount: 0,
    paymentStatus,
    ...(fields.paymentMethod ? { paymentMethod: String(fields.paymentMethod).trim() } : {}),
    ...(fields.notes ? { notes: String(fields.notes).trim() } : {}),
  };

  return recomputeTotals(base);
}

/**
 * Menghitung diff field tingkat atas & bersarang antara dua Canonical Snapshot.
 */
export function computeSnapshotDiff(
  before: Record<string, any>,
  after: Record<string, any>,
  prefix = ""
): SnapshotDiffEntry[] {
  const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
  const diffs: SnapshotDiffEntry[] = [];

  for (const k of keys) {
    const path = prefix ? `${prefix}.${k}` : k;
    const prevVal = before?.[k];
    const nextVal = after?.[k];
    if (JSON.stringify(prevVal) === JSON.stringify(nextVal)) continue;

    if (
      prevVal &&
      nextVal &&
      typeof prevVal === "object" &&
      typeof nextVal === "object" &&
      !Array.isArray(prevVal) &&
      !Array.isArray(nextVal)
    ) {
      diffs.push(...computeSnapshotDiff(prevVal, nextVal, path));
    } else {
      diffs.push({ path, before: prevVal ?? null, after: nextVal ?? null });
    }
  }
  return diffs;
}

/**
 * Menggabungkan patch terstruktur ke snapshot saat ini dan menghitung ulang total + diff secara atomik.
 */
export function applySnapshotPatch(
  current: GeneralDocSnapshot,
  patch: Record<string, any>
): { next: GeneralDocSnapshot; diff: SnapshotDiffEntry[] } {
  const merged: GeneralDocSnapshot = {
    ...current,
    ...(patch.docNumber !== undefined ? { docNumber: String(patch.docNumber).trim() } : {}),
    ...(patch.issueDate !== undefined ? { issueDate: String(patch.issueDate).trim() } : {}),
    ...(patch.dueDate !== undefined ? { dueDate: patch.dueDate ? String(patch.dueDate).trim() : undefined } : {}),
    ...(patch.discount !== undefined ? { discount: Number(patch.discount) } : {}),
    ...(patch.taxRatePercent !== undefined ? { taxRatePercent: Number(patch.taxRatePercent) } : {}),
    ...(patch.paymentStatus !== undefined ? { paymentStatus: patch.paymentStatus } : {}),
    ...(patch.paymentMethod !== undefined ? { paymentMethod: String(patch.paymentMethod).trim() } : {}),
    ...(patch.notes !== undefined ? { notes: String(patch.notes).trim() } : {}),
    issuer: {
      ...current.issuer,
      ...(patch.issuer && typeof patch.issuer === "object" ? patch.issuer : {}),
    },
    recipient: {
      ...current.recipient,
      ...(patch.recipient && typeof patch.recipient === "object" ? patch.recipient : {}),
      ...(patch.recipientName !== undefined ? { name: String(patch.recipientName).trim() } : {}),
      ...(patch.recipientPhone !== undefined ? { phone: String(patch.recipientPhone).trim() } : {}),
      ...(patch.recipientAddress !== undefined ? { address: String(patch.recipientAddress).trim() } : {}),
    },
    items: patch.items !== undefined ? patch.items : current.items,
  };

  if (!ISO_DATE_RE.test(merged.issueDate)) {
    throw new Error("Format issueDate wajib YYYY-MM-DD.");
  }
  if (merged.dueDate && !ISO_DATE_RE.test(merged.dueDate)) {
    throw new Error("Format dueDate wajib YYYY-MM-DD.");
  }

  const next = recomputeTotals(merged);
  const diff = computeSnapshotDiff(current, next);
  return { next, diff };
}
