import type { SheetTabInitSpec } from "./google-workspace.types";

const RGB_SLATE_DARK = { red: 0.2, green: 0.255, blue: 0.333 }; // #334155 (Header netral standar)
const RGB_SLATE_BORDER = { red: 0.118, green: 0.161, blue: 0.231 }; // #1E293B (Garis tebal header/luar)
const RGB_GRID_BORDER = { red: 0.58, green: 0.639, blue: 0.722 }; // #94A3B8 (Garis kisi antar sel)
const RGB_ZEBRA_ALT = { red: 0.945, green: 0.961, blue: 0.976 }; // #F1F5F9 (Zebra genap netral)
const RGB_WHITE = { red: 1, green: 1, blue: 1 };
const RGB_TITLE = { red: 0.059, green: 0.09, blue: 0.165 }; // #0F172A
const RGB_SUBTITLE = { red: 0.392, green: 0.455, blue: 0.545 }; // #64748B

const CURRENCY_HEADER_RE =
  /(?:\(rp\)|debit|kredit|saldo|kas\s*(?:masuk|keluar)|nominal|tagihan|dibayar|diterima|harga|residu|nilai|penyusutan|pendapatan|beban|laba|kewajiban|ekuitas|omzet|dpp|pph|selisih|jumlah\s*transaksi|jan|feb|mar|apr|mei|jun|jul|agu|sep|okt|nov|des|sen|sel|rab|kam|jum|sab|min|total)/i;
const DECIMAL_HEADER_RE = /(?:rasio|tarif|perubahan)/i;
const DATE_HEADER_RE = /(?:tanggal|jatuh\s*tempo|terakhir\s*update)/i;
const WIDE_TEXT_HEADER_RE = /(?:keterangan|uraian|memo|nama\s*akun|nama\s*aset|pos\s*laporan|catatan)/i;
const MEDIUM_TEXT_HEADER_RE = /(?:pihak|kreditur|pelanggan|merchant|kelompok\s*umur|kategori\s*kesehatan)/i;

function resolveColumnWidthPx(header: string): number {
  if (WIDE_TEXT_HEADER_RE.test(header)) return 260;
  if (MEDIUM_TEXT_HEADER_RE.test(header)) return 190;
  if (CURRENCY_HEADER_RE.test(header)) return 145;
  return Math.max(120, Math.min(200, header.length * 9 + 36));
}

/**
 * Menghasilkan batchUpdate requests Google Sheets API untuk merapikan tab dengan palet netral standar:
 * Header Baris 5 slate gelap + teks putih tebal, garis tabel tebal + grid penuh (R5..R500),
 * zebra striping (`addBanding`), lebar kolom lega + wrap text, dan format ribuan/desimal.
 */
export function buildTabStylingRequests(
  tab: Pick<SheetTabInitSpec, "sheetId" | "headerRowValues">,
  options?: { maxStyledRows?: number; includeBanding?: boolean }
): any[] {
  const maxRows = options?.maxStyledRows ?? 500;
  const includeBanding = options?.includeBanding ?? true;
  const colCount = Math.max(1, tab.headerRowValues.length);
  const requests: any[] = [];

  // 1. Styling judul (Row 1) & subjudul (Row 2)
  requests.push(
    {
      repeatCell: {
        range: { sheetId: tab.sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: colCount },
        cell: { userEnteredFormat: { textFormat: { bold: true, fontSize: 12, foregroundColor: RGB_TITLE } } },
        fields: "userEnteredFormat.textFormat",
      },
    },
    {
      repeatCell: {
        range: { sheetId: tab.sheetId, startRowIndex: 1, endRowIndex: 2, startColumnIndex: 0, endColumnIndex: colCount },
        cell: { userEnteredFormat: { textFormat: { italic: true, fontSize: 9, foregroundColor: RGB_SUBTITLE } } },
        fields: "userEnteredFormat.textFormat",
      },
    }
  );

  // 2. Tinggi baris header & data (Row 5 lebih tinggi agar lega)
  requests.push(
    {
      updateDimensionProperties: {
        range: { sheetId: tab.sheetId, dimension: "ROWS", startIndex: 4, endIndex: 5 },
        properties: { pixelSize: 34 },
        fields: "pixelSize",
      },
    },
    {
      updateDimensionProperties: {
        range: { sheetId: tab.sheetId, dimension: "ROWS", startIndex: 5, endIndex: maxRows },
        properties: { pixelSize: 24 },
        fields: "pixelSize",
      },
    }
  );

  // 3. Zebra Striping (Alternating Colors) netral pada Row 5..maxRows
  if (includeBanding) {
    requests.push({
      addBanding: {
        bandedRange: {
          range: { sheetId: tab.sheetId, startRowIndex: 4, endRowIndex: maxRows, startColumnIndex: 0, endColumnIndex: colCount },
          rowProperties: {
            headerColor: RGB_SLATE_DARK,
            firstBandColor: RGB_WHITE,
            secondBandColor: RGB_ZEBRA_ALT,
          },
        },
      },
    });
  } else {
    requests.push({
      repeatCell: {
        range: { sheetId: tab.sheetId, startRowIndex: 4, endRowIndex: 5, startColumnIndex: 0, endColumnIndex: colCount },
        cell: { userEnteredFormat: { backgroundColor: RGB_SLATE_DARK } },
        fields: "userEnteredFormat.backgroundColor",
      },
    });
  }

  // 4. Header Row 5: Teks putih bold, middle-aligned, wrap
  requests.push({
    repeatCell: {
      range: { sheetId: tab.sheetId, startRowIndex: 4, endRowIndex: 5, startColumnIndex: 0, endColumnIndex: colCount },
      cell: {
        userEnteredFormat: {
          textFormat: { bold: true, fontSize: 10, foregroundColor: RGB_WHITE },
          verticalAlignment: "MIDDLE",
          wrapStrategy: "WRAP",
        },
      },
      fields: "userEnteredFormat(textFormat,verticalAlignment,wrapStrategy)",
    },
  });

  // 5. Data Rows (R6..maxRows): Format per kolom + lebar kolom proporsional
  tab.headerRowValues.forEach((header, idx) => {
    const isDate = DATE_HEADER_RE.test(header);
    const isDecimal = !isDate && DECIMAL_HEADER_RE.test(header);
    const isCurrency = !isDate && !isDecimal && CURRENCY_HEADER_RE.test(header);
    const isWide = WIDE_TEXT_HEADER_RE.test(header);

    const cellFormat: Record<string, any> = {
      verticalAlignment: "MIDDLE",
      textFormat: { fontSize: 10, foregroundColor: RGB_TITLE },
      wrapStrategy: isWide ? "WRAP" : "OVERFLOW_CELL",
    };

    if (isDate) {
      cellFormat.numberFormat = { type: "DATE", pattern: "yyyy-mm-dd" };
      cellFormat.horizontalAlignment = "CENTER";
    } else if (isCurrency) {
      cellFormat.numberFormat = { type: "NUMBER", pattern: '#,##0;(#,##0);"-"' };
      cellFormat.horizontalAlignment = "RIGHT";
    } else if (isDecimal) {
      cellFormat.numberFormat = { type: "NUMBER", pattern: "#,##0.00" };
      cellFormat.horizontalAlignment = "RIGHT";
    }

    const fieldParts = ["verticalAlignment", "textFormat", "wrapStrategy"];
    if (cellFormat.numberFormat) fieldParts.push("numberFormat");
    if (cellFormat.horizontalAlignment) fieldParts.push("horizontalAlignment");

    requests.push(
      {
        repeatCell: {
          range: { sheetId: tab.sheetId, startRowIndex: 5, endRowIndex: maxRows, startColumnIndex: idx, endColumnIndex: idx + 1 },
          cell: { userEnteredFormat: cellFormat },
          fields: `userEnteredFormat(${fieldParts.join(",")})`,
        },
      },
      {
        updateDimensionProperties: {
          range: { sheetId: tab.sheetId, dimension: "COLUMNS", startIndex: idx, endIndex: idx + 1 },
          properties: { pixelSize: resolveColumnWidthPx(header) },
          fields: "pixelSize",
        },
      }
    );
  });

  // 6. Garis tebal (bingkai luar & pemisah header Row 5) + garis kisi antar sel (Row 5..maxRows)
  const mediumBorder = { style: "SOLID_MEDIUM", color: RGB_SLATE_BORDER };
  const innerBorder = { style: "SOLID", color: RGB_GRID_BORDER };

  requests.push(
    {
      updateBorders: {
        range: { sheetId: tab.sheetId, startRowIndex: 4, endRowIndex: maxRows, startColumnIndex: 0, endColumnIndex: colCount },
        top: mediumBorder,
        bottom: mediumBorder,
        left: mediumBorder,
        right: mediumBorder,
        innerHorizontal: innerBorder,
        innerVertical: innerBorder,
      },
    },
    {
      updateBorders: {
        range: { sheetId: tab.sheetId, startRowIndex: 4, endRowIndex: 5, startColumnIndex: 0, endColumnIndex: colCount },
        top: mediumBorder,
        bottom: mediumBorder,
        left: mediumBorder,
        right: mediumBorder,
        innerVertical: { style: "SOLID", color: RGB_WHITE },
      },
    }
  );

  return requests;
}
