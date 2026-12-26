import { describe, it, expect } from "bun:test";
import { parseGoogleSpreadsheetInput } from "../../../src/modules/owner/kb/sheets/helpers/spreadsheet-url.parser";
import {
  fetchPublicGoogleSheetCsv,
  parseRfc4180Csv,
} from "../../../src/adapters/google-workspace/public-sheet-csv.client";

describe("Live Spreadsheet KB: URL Anti-SSRF & Public CSV Client", () => {
  it("menerima URL Google Sheets resmi beserta #gid dan menolak URL non-Google / SSRF", () => {
    const parsed = parseGoogleSpreadsheetInput(
      "https://docs.google.com/spreadsheets/d/1dxkXeVW2rxENO-XL2Bp4ZtgokCDjOu8QRi2kEPKqtEs/edit#gid=123456"
    );
    expect(parsed.spreadsheetId).toBe("1dxkXeVW2rxENO-XL2Bp4ZtgokCDjOu8QRi2kEPKqtEs");
    expect(parsed.gid).toBe("123456");

    const rawId = parseGoogleSpreadsheetInput("1dxkXeVW2rxENO-XL2Bp4ZtgokCDjOu8QRi2kEPKqtEs");
    expect(rawId.spreadsheetId).toBe("1dxkXeVW2rxENO-XL2Bp4ZtgokCDjOu8QRi2kEPKqtEs");
    expect(rawId.gid).toBeNull();

    // Tolak SSRF & protokol tidak aman
    expect(() => parseGoogleSpreadsheetInput("http://127.0.0.1:8080/spreadsheets/d/1dxkXeVW2rxENO-XL2Bp4ZtgokCDjOu8QRi2kEPKqtEs")).toThrow();
    expect(() => parseGoogleSpreadsheetInput("https://169.254.169.254/latest/meta-data")).toThrow();
    expect(() => parseGoogleSpreadsheetInput("https://evil.example.com/spreadsheets/d/1dxkXeVW2rxENO-XL2Bp4ZtgokCDjOu8QRi2kEPKqtEs")).toThrow();
    expect(() => parseGoogleSpreadsheetInput("http://docs.google.com/spreadsheets/d/1dxkXeVW2rxENO-XL2Bp4ZtgokCDjOu8QRi2kEPKqtEs")).toThrow();
  });

  it("mem-parse CSV RFC-4180 dengan BOM, koma dalam tanda kutip, kutip ganda ter-escape, dan newline", () => {
    const csv =
      '\uFEFFKota,Software,Catatan\r\nSemarang,"AutoCAD, SketchUp","Siap ""offline""\nTembalang"\r\nJogja,Revit,Ready';
    const rows = parseRfc4180Csv(csv);
    expect(rows).toEqual([
      ["Kota", "Software", "Catatan"],
      ["Semarang", "AutoCAD, SketchUp", 'Siap "offline"\nTembalang'],
      ["Jogja", "Revit", "Ready"],
    ]);
  });

  it("mendeteksi halaman login HTML Google saat sheet masih privat", async () => {
    const mockFetch: any = async () => ({
      ok: true,
      status: 200,
      url: "https://docs.google.com/spreadsheets/d/1dxkXeVW2rxENO-XL2Bp4ZtgokCDjOu8QRi2kEPKqtEs/gviz/tq?tqx=out:csv",
      headers: new Headers({ "content-type": "text/html; charset=utf-8" }),
      text: async () => "<!DOCTYPE html><html><body>Sign in - Google Accounts</body></html>",
    });

    const res = await fetchPublicGoogleSheetCsv({
      spreadsheetId: "1dxkXeVW2rxENO-XL2Bp4ZtgokCDjOu8QRi2kEPKqtEs",
      fetchFn: mockFetch,
    });
    expect(res.ok).toBe(false);
    expect(res.errorCode).toBe("NO_SCOPE");
    expect(res.errorMessage).toContain("privat");
  });

  it("berhasil mengambil CSV publik yang valid", async () => {
    const mockFetch: any = async () => ({
      ok: true,
      status: 200,
      url: "https://docs.google.com/spreadsheets/d/1dxkXeVW2rxENO-XL2Bp4ZtgokCDjOu8QRi2kEPKqtEs/gviz/tq?tqx=out:csv",
      headers: new Headers({ "content-type": "text/csv; charset=utf-8" }),
      text: async () => "Kota,Status\nSemarang,READY\nJogja,FULL\n",
    });

    const res = await fetchPublicGoogleSheetCsv({
      spreadsheetId: "1dxkXeVW2rxENO-XL2Bp4ZtgokCDjOu8QRi2kEPKqtEs",
      fetchFn: mockFetch,
    });
    expect(res.ok).toBe(true);
    expect(res.data).toEqual([
      ["Kota", "Status"],
      ["Semarang", "READY"],
      ["Jogja", "FULL"],
    ]);
  });
});
