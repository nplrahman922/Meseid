import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { GeneralDocSnapshot, GeneralDocTemplateKey } from "./doc-templates.registry";
import { toTerbilangRupiah } from "./terbilang.helper";

const TITLES: Record<GeneralDocTemplateKey, string> = {
  invoice: "INVOICE TAGIHAN",
  quotation: "PENAWARAN HARGA (QUOTATION)",
  receipt: "KWITANSI PEMBAYARAN",
};

const PAYMENT_STATUS_LABEL: Record<GeneralDocSnapshot["paymentStatus"], string> = {
  paid: "LUNAS",
  partial: "DIBAYAR SEBAGIAN",
  unpaid: "BELUM LUNAS",
};

function sanitizePdf(raw: string | null | undefined): string {
  return String(raw ?? "")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x20-\xFF]/g, " ");
}

function formatIdr(n: number): string {
  return `Rp ${Math.round(n).toLocaleString("id-ID")}`;
}

function drawText(page: PDFPage, text: string, x: number, y: number, font: PDFFont, size: number, gray = 0.08) {
  page.drawText(sanitizePdf(text), { x, y, size, font, color: rgb(gray, gray, gray) });
}

function drawRight(page: PDFPage, text: string, rightX: number, y: number, font: PDFFont, size: number, gray = 0.08) {
  const clean = sanitizePdf(text);
  const width = font.widthOfTextAtSize(clean, size);
  page.drawText(clean, { x: rightX - width, y, size, font, color: rgb(gray, gray, gray) });
}

/**
 * Merender Canonical JSON Snapshot dokumen bisnis (invoice/quotation/receipt)
 * menjadi berkas PDF resmi tanpa Chromium/Puppeteer (< 2 MB memori).
 */
export async function renderGeneralDocPdf(snapshot: GeneralDocSnapshot, versionNo: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const italic = await doc.embedFont(StandardFonts.HelveticaOblique);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 48;
  const rightX = pageWidth - margin;
  const isReceipt = snapshot.templateKey === "receipt";
  const statusLabel = PAYMENT_STATUS_LABEL[snapshot.paymentStatus] || snapshot.paymentStatus.toUpperCase();

  let page = doc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  // Header Penerbit (kiri) & Judul Dokumen + Metadata (kanan)
  drawText(page, snapshot.issuer.businessName.toUpperCase(), margin, y, bold, 13, 0.05);
  drawRight(page, `${TITLES[snapshot.templateKey]} (v${versionNo})`, rightX, y, bold, 12, 0.05);
  y -= 15;

  if (snapshot.issuer.address) {
    drawText(page, snapshot.issuer.address.slice(0, 72), margin, y, font, 9, 0.3);
    y -= 13;
  }
  if (snapshot.issuer.phone || snapshot.issuer.email) {
    drawText(page, [snapshot.issuer.phone, snapshot.issuer.email].filter(Boolean).join(" | "), margin, y, font, 9, 0.3);
    y -= 13;
  }

  y -= 4;
  page.drawLine({ start: { x: margin, y }, end: { x: rightX, y }, thickness: 1.3, color: rgb(0.1, 0.1, 0.1) });
  y -= 20;

  const metaStartY = y;
  drawText(page, isReceipt ? "SUDAH TERIMA DARI:" : "KEPADA:", margin, y, bold, 8.5, 0.35);
  y -= 13;
  drawText(page, snapshot.recipient.name, margin, y, bold, 10.5, 0.06);
  y -= 13;
  for (const extra of [snapshot.recipient.company, snapshot.recipient.phone, snapshot.recipient.address?.slice(0, 58)]) {
    if (extra) {
      drawText(page, extra, margin, y, font, 9, 0.25);
      y -= 12;
    }
  }

  let ry = metaStartY;
  drawRight(page, `Nomor: ${snapshot.docNumber}`, rightX, ry, bold, 9.5, 0.08);
  ry -= 14;
  drawRight(page, `Tanggal: ${snapshot.issueDate}`, rightX, ry, font, 9, 0.2);
  if (snapshot.dueDate && !isReceipt) {
    ry -= 13;
    drawRight(page, `Jatuh Tempo: ${snapshot.dueDate}`, rightX, ry, font, 9, 0.2);
  }
  ry -= 13;
  drawRight(page, `Status: ${statusLabel}`, rightX, ry, bold, 9, 0.12);
  if (snapshot.paymentMethod) {
    ry -= 13;
    drawRight(page, `Metode: ${snapshot.paymentMethod}`, rightX, ry, font, 9, 0.2);
  }

  y = Math.min(y, ry) - 16;

  // Khusus Kwitansi: kotak highlight UANG SEJUMLAH (Terbilang) resmi Indonesia
  if (isReceipt) {
    const terbilangText = `# ${toTerbilangRupiah(snapshot.totalAmount)} #`;
    page.drawRectangle({
      x: margin,
      y: y - 34,
      width: rightX - margin,
      height: 38,
      color: rgb(0.95, 0.96, 0.97),
      borderColor: rgb(0.75, 0.78, 0.82),
      borderWidth: 0.8,
    });
    drawText(page, "UANG SEJUMLAH (TERBILANG):", margin + 10, y - 10, bold, 8, 0.3);
    drawText(page, terbilangText.slice(0, 82), margin + 10, y - 24, italic, 10, 0.06);
    y -= 48;
    drawText(page, "UNTUK PEMBAYARAN:", margin, y, bold, 8.5, 0.35);
    y -= 14;
  }

  const drawTableHead = () => {
    page.drawRectangle({ x: margin, y: y - 4, width: rightX - margin, height: 18, color: rgb(0.93, 0.93, 0.93) });
    drawText(page, "ITEM / DESKRIPSI", margin + 6, y + 1, bold, 8.5, 0.1);
    drawRight(page, "QTY", margin + 300, y + 1, bold, 8.5, 0.1);
    drawRight(page, "HARGA SATUAN", margin + 405, y + 1, bold, 8.5, 0.1);
    drawRight(page, "SUBTOTAL", rightX - 6, y + 1, bold, 8.5, 0.1);
    y -= 20;
  };
  drawTableHead();

  for (const item of snapshot.items) {
    if (y < 170) {
      page = doc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
      drawTableHead();
    }
    const label = item.unit ? `${item.name} (${item.unit})` : item.name;
    drawText(page, label.slice(0, 48), margin + 6, y, font, 9, 0.08);
    drawRight(page, String(item.qty), margin + 300, y, font, 9, 0.15);
    drawRight(page, formatIdr(item.unitPrice), margin + 405, y, font, 9, 0.15);
    drawRight(page, formatIdr(item.total), rightX - 6, y, font, 9, 0.08);
    y -= 6;
    page.drawLine({ start: { x: margin, y }, end: { x: rightX, y }, thickness: 0.4, color: rgb(0.84, 0.84, 0.84) });
    y -= 13;
  }

  y -= 8;
  drawRight(page, `Subtotal: ${formatIdr(snapshot.subtotal)}`, rightX - 6, y, font, 9.5, 0.2);
  y -= 14;
  if (snapshot.discount > 0) {
    drawRight(page, `Diskon: -${formatIdr(snapshot.discount)}`, rightX - 6, y, font, 9.5, 0.2);
    y -= 14;
  }
  if (snapshot.taxRatePercent > 0) {
    drawRight(page, `Pajak (${snapshot.taxRatePercent}%): ${formatIdr(snapshot.taxAmount)}`, rightX - 6, y, font, 9.5, 0.2);
    y -= 14;
  }

  page.drawLine({ start: { x: rightX - 210, y: y + 6 }, end: { x: rightX, y: y + 6 }, thickness: 1, color: rgb(0.1, 0.1, 0.1) });
  y -= 8;

  if (isReceipt) {
    // Kotak nominal resmi sebelah kiri + ringkasan total kanan
    page.drawRectangle({
      x: margin,
      y: y - 22,
      width: 225,
      height: 28,
      color: rgb(0.95, 0.96, 0.97),
      borderColor: rgb(0.15, 0.15, 0.15),
      borderWidth: 1,
    });
    drawText(page, `JUMLAH: ${formatIdr(snapshot.totalAmount)}`, margin + 10, y - 12, bold, 11, 0.05);
  } else {
    drawText(page, `Terbilang: ${toTerbilangRupiah(snapshot.totalAmount)}`.slice(0, 62), margin, y, italic, 8.5, 0.3);
  }
  drawRight(page, `TOTAL: ${formatIdr(snapshot.totalAmount)}`, rightX - 6, y, bold, 11.5, 0.05);
  y -= 34;

  if (snapshot.notes || snapshot.paymentMethod) {
    drawText(page, "CATATAN:", margin, y, bold, 8.5, 0.35);
    y -= 13;
    if (snapshot.paymentMethod) {
      drawText(page, `Metode Pembayaran: ${snapshot.paymentMethod}`, margin, y, font, 9, 0.2);
      y -= 12;
    }
    if (snapshot.notes) {
      drawText(page, snapshot.notes.slice(0, 110), margin, y, font, 9, 0.2);
      y -= 12;
    }
    y -= 10;
  }

  // Blok tanda tangan resmi (khusus Kwitansi: Penerima & Penyetor; Invoice/Quotation: Hormat Kami)
  if (y < 110) {
    page = doc.addPage([pageWidth, pageHeight]);
    y = pageHeight - margin;
  }
  drawRight(page, `${snapshot.issueDate}`, rightX - 10, y, font, 9, 0.2);
  y -= 14;
  if (isReceipt) {
    drawText(page, "Penyetor / Pembayar,", margin + 10, y, font, 9, 0.2);
    drawRight(page, "Penerima Pembayaran,", rightX - 10, y, font, 9, 0.2);
    y -= 42;
    page.drawLine({ start: { x: margin + 6, y }, end: { x: margin + 156, y }, thickness: 0.7, color: rgb(0.2, 0.2, 0.2) });
    page.drawLine({ start: { x: rightX - 160, y }, end: { x: rightX - 6, y }, thickness: 0.7, color: rgb(0.2, 0.2, 0.2) });
    y -= 12;
    drawText(page, snapshot.recipient.name.slice(0, 32), margin + 10, y, bold, 9, 0.08);
    drawRight(page, snapshot.issuer.businessName.slice(0, 32), rightX - 10, y, bold, 9, 0.08);
  } else {
    drawRight(page, "Hormat kami,", rightX - 10, y, font, 9, 0.2);
    y -= 42;
    page.drawLine({ start: { x: rightX - 160, y }, end: { x: rightX - 6, y }, thickness: 0.7, color: rgb(0.2, 0.2, 0.2) });
    y -= 12;
    drawRight(page, snapshot.issuer.businessName.slice(0, 32), rightX - 10, y, bold, 9, 0.08);
  }

  return doc.save();
}
