import { PDFDocument, type PDFFont, type PDFPage, rgb, StandardFonts } from "pdf-lib";

export const A4_PORTRAIT: [number, number] = [595.28, 841.89];
export const A4_LANDSCAPE: [number, number] = [841.89, 595.28];

const BLACK = rgb(0, 0, 0);
const DARK_GRAY = rgb(0.2, 0.2, 0.2);
const GRID_GRAY = rgb(0.75, 0.75, 0.75);
const HEADER_FILL = rgb(0.94, 0.94, 0.94);

export function sanitizePdfText(raw: string | null | undefined): string {
  return String(raw ?? "")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x20-\xFF]/g, " ");
}

/**
 * Format akuntansi korporat: angka negatif pakai kurung `(125.000)`, nol menjadi `-`.
 */
export function formatAccountingRp(amount: number): string {
  const n = Math.round(Number(amount || 0));
  if (!Number.isFinite(n) || n === 0) return "-";
  const abs = Math.abs(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return n < 0 ? `(${abs})` : abs;
}

export interface PdfRenderContext {
  doc: PDFDocument;
  fontRegular: PDFFont;
  fontBold: PDFFont;
}

export async function createMonochromePdfContext(): Promise<PdfRenderContext> {
  const doc = await PDFDocument.create();
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  return { doc, fontRegular, fontBold };
}

export interface TableColumnDef {
  header: string;
  width: number;
  align?: "left" | "right" | "center";
}

export interface TableRowData {
  cells: string[];
  isTotal?: boolean;
  isSection?: boolean;
}

export function drawCenteredBanner(
  page: PDFPage,
  ctx: PdfRenderContext,
  opts: {
    businessName: string;
    subtitleLine?: string | null;
    reportTitle: string;
    periodLabel: string;
  }
): number {
  const { width, height } = page.getSize();
  const centerText = (text: string, size: number, font: PDFFont, y: number, color = BLACK) => {
    const clean = sanitizePdfText(text);
    const tw = font.widthOfTextAtSize(clean, size);
    page.drawText(clean, { x: Math.max(32, (width - tw) / 2), y, size, font, color });
  };

  let y = height - 42;
  centerText(opts.businessName.toUpperCase(), 12, ctx.fontBold, y);
  if (opts.subtitleLine) {
    y -= 13;
    centerText(opts.subtitleLine, 8.5, ctx.fontRegular, y, DARK_GRAY);
  }
  y -= 16;
  centerText(opts.reportTitle.toUpperCase(), 11, ctx.fontBold, y);
  y -= 13;
  centerText(opts.periodLabel, 9, ctx.fontRegular, y, DARK_GRAY);
  y -= 12;
  centerText("Disajikan dalam Rupiah (Rp), kecuali dinyatakan lain.", 8, ctx.fontRegular, y, DARK_GRAY);

  y -= 8;
  page.drawLine({ start: { x: 32, y }, end: { x: width - 32, y }, thickness: 1.2, color: BLACK });
  return y - 16;
}

export function drawGridTable(
  ctx: PdfRenderContext,
  initialPage: PDFPage,
  pageSize: [number, number],
  startY: number,
  columns: TableColumnDef[],
  rows: TableRowData[],
  tableTitle?: string
): { page: PDFPage; y: number } {
  let page = initialPage;
  let y = startY;
  const marginX = 32;
  const rowH = 17;
  const fontSize = columns.length > 9 ? 7.2 : 8.2;

  const drawHeader = () => {
    if (tableTitle && y === startY) {
      page.drawText(sanitizePdfText(tableTitle), { x: marginX, y, size: 9.5, font: ctx.fontBold, color: BLACK });
      y -= 14;
    }
    let cx = marginX;
    for (const col of columns) {
      page.drawRectangle({
        x: cx,
        y: y - rowH,
        width: col.width,
        height: rowH,
        color: HEADER_FILL,
        borderColor: GRID_GRAY,
        borderWidth: 0.6,
      });
      const clean = sanitizePdfText(col.header);
      const tw = ctx.fontBold.widthOfTextAtSize(clean, fontSize);
      const tx = col.align === "right" ? cx + col.width - tw - 4 : cx + 4;
      page.drawText(clean, { x: Math.max(cx + 2, tx), y: y - 12, size: fontSize, font: ctx.fontBold, color: BLACK });
      cx += col.width;
    }
    page.drawLine({
      start: { x: marginX, y: y - rowH },
      end: { x: cx, y: y - rowH },
      thickness: 1.1,
      color: BLACK,
    });
    y -= rowH;
  };

  drawHeader();

  for (const row of rows) {
    if (y - rowH < 52) {
      page = ctx.doc.addPage(pageSize);
      y = pageSize[1] - 42;
      drawHeader();
    }
    let cx = marginX;
    const useBold = Boolean(row.isTotal || row.isSection);
    const font = useBold ? ctx.fontBold : ctx.fontRegular;

    for (let i = 0; i < columns.length; i++) {
      const col = columns[i];
      page.drawRectangle({
        x: cx,
        y: y - rowH,
        width: col.width,
        height: rowH,
        ...(row.isSection || row.isTotal ? { color: HEADER_FILL } : {}),
        borderColor: GRID_GRAY,
        borderWidth: 0.5,
      });

      const raw = sanitizePdfText(row.cells[i] ?? "");
      const maxChars = Math.max(4, Math.floor(col.width / (fontSize * 0.52)));
      const text = raw.length > maxChars ? `${raw.slice(0, maxChars - 2)}..` : raw;
      const tw = font.widthOfTextAtSize(text, fontSize);
      const tx = col.align === "right" ? cx + col.width - tw - 4 : cx + 4;
      page.drawText(text, { x: Math.max(cx + 2, tx), y: y - 12, size: fontSize, font, color: BLACK });
      cx += col.width;
    }
    if (row.isTotal) {
      page.drawLine({ start: { x: marginX, y }, end: { x: cx, y }, thickness: 0.8, color: BLACK });
      page.drawLine({ start: { x: marginX, y: y - rowH }, end: { x: cx, y: y - rowH }, thickness: 1.5, color: BLACK });
    }
    y -= rowH;
  }

  return { page, y: y - 12 };
}

export function drawSignatureBlock(
  ctx: PdfRenderContext,
  currentPage: PDFPage,
  pageSize: [number, number],
  currentY: number,
  opts: { cityName: string; printDate: string; preparedBy: string; approvedBy: string; note?: string | null }
): PDFPage {
  let page = currentPage;
  let y = currentY;
  if (y < 110) {
    page = ctx.doc.addPage(pageSize);
    y = pageSize[1] - 60;
  }
  const { width } = page.getSize();
  if (opts.note?.trim()) {
    page.drawText(sanitizePdfText(`Catatan: ${opts.note.trim()}`), {
      x: 32,
      y,
      size: 8.5,
      font: ctx.fontRegular,
      color: DARK_GRAY,
    });
    y -= 18;
  }

  const placeDate = sanitizePdfText(`${opts.cityName}, ${opts.printDate}`);
  page.drawText(placeDate, { x: width - 210, y, size: 9, font: ctx.fontRegular, color: BLACK });
  y -= 14;

  page.drawText("Disusun oleh,", { x: 64, y, size: 9, font: ctx.fontRegular, color: BLACK });
  page.drawText("Disetujui oleh,", { x: width - 210, y, size: 9, font: ctx.fontRegular, color: BLACK });
  y -= 42;

  page.drawLine({ start: { x: 54, y }, end: { x: 194, y }, thickness: 0.8, color: BLACK });
  page.drawLine({ start: { x: width - 220, y }, end: { x: width - 70, y }, thickness: 0.8, color: BLACK });
  y -= 12;

  page.drawText(sanitizePdfText(opts.preparedBy), { x: 64, y, size: 9, font: ctx.fontBold, color: BLACK });
  page.drawText(sanitizePdfText(opts.approvedBy), { x: width - 210, y, size: 9, font: ctx.fontBold, color: BLACK });
  return page;
}

export function drawPageNumbers(ctx: PdfRenderContext): void {
  const pages = ctx.doc.getPages();
  const total = pages.length;
  pages.forEach((p, idx) => {
    const { width } = p.getSize();
    const label = sanitizePdfText(`Meseid Pembukuan  |  Halaman ${idx + 1} dari ${total}`);
    const tw = ctx.fontRegular.widthOfTextAtSize(label, 7.5);
    p.drawText(label, { x: width - tw - 32, y: 20, size: 7.5, font: ctx.fontRegular, color: DARK_GRAY });
  });
}
