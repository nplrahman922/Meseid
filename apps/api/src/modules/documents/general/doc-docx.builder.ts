import { deflateRawSync } from "node:zlib";
import type { GeneralDocSnapshot, GeneralDocTemplateKey } from "./doc-templates.registry";
import { toTerbilangRupiah } from "./terbilang.helper";

const TITLES: Record<GeneralDocTemplateKey, string> = {
  invoice: "INVOICE TAGIHAN",
  quotation: "PENAWARAN HARGA (QUOTATION)",
  receipt: "KWITANSI PEMBAYARAN",
};

const STATUS_ID: Record<GeneralDocSnapshot["paymentStatus"], string> = {
  paid: "LUNAS",
  partial: "DIBAYAR SEBAGIAN",
  unpaid: "BELUM LUNAS",
};

function escXml(str: string): string {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function paragraphXml(text: string, bold = false): string {
  const rPr = bold ? "<w:rPr><w:b/></w:rPr>" : "";
  return `<w:p><w:r>${rPr}<w:t xml:space="preserve">${escXml(text)}</w:t></w:r></w:p>`;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function buildZip(entries: Array<{ name: string; data: Uint8Array }>): Uint8Array {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const raw = Buffer.from(entry.data);
    const compressed = deflateRawSync(raw);
    const crc = crc32(raw);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, nameBuf, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBuf);

    offset += local.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return new Uint8Array(Buffer.concat([...localParts, centralDir, eocd]));
}

/**
 * Merender Canonical JSON Snapshot dokumen bisnis ke berkas OOXML `.docx` murni tanpa dependensi eksternal.
 */
export function buildGeneralDocDocx(snapshot: GeneralDocSnapshot, versionNo: number): Uint8Array {
  const isReceipt = snapshot.templateKey === "receipt";
  const partyLabel = isReceipt ? "Sudah Terima Dari" : "Kepada";
  const statusLabel = STATUS_ID[snapshot.paymentStatus] || snapshot.paymentStatus.toUpperCase();
  const lines = [
    paragraphXml(`${snapshot.issuer.businessName} — ${TITLES[snapshot.templateKey]} (v${versionNo})`, true),
    paragraphXml(`Nomor: ${snapshot.docNumber} | Tanggal: ${snapshot.issueDate}${snapshot.dueDate ? ` | Jatuh Tempo: ${snapshot.dueDate}` : ""}`),
    paragraphXml(`${partyLabel}: ${snapshot.recipient.name}${snapshot.recipient.company ? ` (${snapshot.recipient.company})` : ""}`),
    paragraphXml(`Status: ${statusLabel}${snapshot.paymentMethod ? ` | Metode: ${snapshot.paymentMethod}` : ""}`),
    ...(isReceipt ? [paragraphXml(`Uang Sejumlah (Terbilang): ${toTerbilangRupiah(snapshot.totalAmount)}`, true)] : []),
    paragraphXml("--- Rincian Item ---", true),
    ...snapshot.items.map(
      (i, idx) =>
        paragraphXml(
          `${idx + 1}. ${i.name} — Qty ${i.qty} x Rp ${i.unitPrice.toLocaleString("id-ID")} = Rp ${i.total.toLocaleString("id-ID")}`
        )
    ),
    paragraphXml(`Subtotal: Rp ${snapshot.subtotal.toLocaleString("id-ID")}`),
    ...(snapshot.discount > 0 ? [paragraphXml(`Diskon: -Rp ${snapshot.discount.toLocaleString("id-ID")}`)] : []),
    ...(snapshot.taxRatePercent > 0
      ? [paragraphXml(`Pajak (${snapshot.taxRatePercent}%): Rp ${snapshot.taxAmount.toLocaleString("id-ID")}`)]
      : []),
    paragraphXml(`TOTAL: Rp ${snapshot.totalAmount.toLocaleString("id-ID")}`, true),
    ...(snapshot.notes ? [paragraphXml(`Catatan: ${snapshot.notes}`)] : []),
  ].join("");

  const docXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${lines}<w:sectPr/></w:body></w:document>`;
  const contentTypesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
    `</Types>`;
  const relsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
    `</Relationships>`;

  return buildZip([
    { name: "[Content_Types].xml", data: Buffer.from(contentTypesXml, "utf8") },
    { name: "_rels/.rels", data: Buffer.from(relsXml, "utf8") },
    { name: "word/document.xml", data: Buffer.from(docXml, "utf8") },
  ]);
}
