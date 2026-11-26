import { classifyWorkspaceHttpError } from "./workspace-auth.helper";
import { buildTabStylingRequests } from "./sheets-styler.helper";
import type {
  CreatedSpreadsheetResult,
  DeveloperMetadataMatch,
  GoogleWorkspaceApiResult,
  NamedRangeInput,
  ProtectedRangeInput,
  SheetTabInitSpec,
} from "./google-workspace.types";

const SHEETS_API_BASE = "https://sheets.googleapis.com/v4/spreadsheets";

export function buildProtectedRangeRequests(items: ProtectedRangeInput[]): any[] {
  return items.map((p) => {
    const range: Record<string, any> = {
      sheetId: p.sheetId,
      startRowIndex: p.startRowIndex,
      startColumnIndex: p.startColumnIndex,
    };
    if (typeof p.endRowIndex === "number") range.endRowIndex = p.endRowIndex;
    if (typeof p.endColumnIndex === "number") range.endColumnIndex = p.endColumnIndex;
    return {
      addProtectedRange: {
        protectedRange: {
          range,
          description: p.description,
          warningOnly: p.warningOnly ?? true,
        },
      },
    };
  });
}

export function buildNamedRangeRequests(items: NamedRangeInput[]): any[] {
  return items.map((n) => ({
    addNamedRange: {
      namedRange: {
        name: n.name,
        range: {
          sheetId: n.sheetId,
          startRowIndex: n.startRowIndex,
          endRowIndex: n.endRowIndex,
          startColumnIndex: n.startColumnIndex,
          endColumnIndex: n.endColumnIndex,
        },
      },
    },
  }));
}

export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<GoogleWorkspaceApiResult<{
  spreadsheetId: string;
  title: string;
  locale?: string;
  sheets: Array<{ sheetId: number; title: string; mergesCount: number }>;
}>> {
  const url = `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,properties(title,locale),sheets(properties(sheetId,title),merges)`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const errText = await res.text();
    return {
      ok: false,
      errorCode: classifyWorkspaceHttpError(res.status, errText),
      errorMessage: errText,
      statusCode: res.status,
    };
  }
  const json = (await res.json()) as any;
  return {
    ok: true,
    data: {
      spreadsheetId: json.spreadsheetId,
      title: json.properties?.title || "",
      locale: json.properties?.locale,
      sheets: Array.isArray(json.sheets)
        ? json.sheets.map((s: any) => ({
            sheetId: s.properties?.sheetId,
            title: s.properties?.title || "",
            mergesCount: Array.isArray(s.merges) ? s.merges.length : 0,
          }))
        : [],
    },
  };
}

/**
 * Membuat Google Spreadsheet baru lengkap dengan tab, header Row 5 (tanpa merge), Named Ranges, & Protected Ranges.
 */
export async function createSpreadsheetWithTabs(
  accessToken: string,
  params: { title: string; tabs: SheetTabInitSpec[] }
): Promise<GoogleWorkspaceApiResult<CreatedSpreadsheetResult>> {
  const createRes = await fetch(SHEETS_API_BASE, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      properties: { title: params.title, timeZone: "Asia/Jakarta" },
      sheets: params.tabs.map((tab) => ({
        properties: {
          sheetId: tab.sheetId,
          title: tab.title,
          gridProperties: { frozenRowCount: tab.frozenRows ?? 5, rowCount: 500, columnCount: 20 },
        },
      })),
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    return {
      ok: false,
      errorCode: classifyWorkspaceHttpError(createRes.status, errText),
      errorMessage: errText,
      statusCode: createRes.status,
    };
  }

  const created = (await createRes.json()) as any;
  const spreadsheetId = created.spreadsheetId as string;

  const batchRequests: any[] = [];
  for (const tab of params.tabs) {
    const rows = [
      [{ userEnteredValue: { stringValue: tab.bannerTitle } }],
      [{ userEnteredValue: { stringValue: tab.bannerSubtitle } }],
      [],
      [],
      tab.headerRowValues.map((h) => ({ userEnteredValue: { stringValue: h } })),
    ];
    batchRequests.push({
      updateCells: {
        start: { sheetId: tab.sheetId, rowIndex: 0, columnIndex: 0 },
        rows: rows.map((values) => ({ values })),
        fields: "userEnteredValue",
      },
    });
    if (tab.protectedRanges?.length) {
      batchRequests.push(...buildProtectedRangeRequests(tab.protectedRanges));
    }
    if (tab.namedRanges?.length) {
      batchRequests.push(...buildNamedRangeRequests(tab.namedRanges));
    }
    batchRequests.push(...buildTabStylingRequests(tab));
  }

  if (batchRequests.length > 0) {
    const buRes = await executeSpreadsheetBatchUpdate(accessToken, spreadsheetId, batchRequests);
    if (!buRes.ok) return { ...buRes, data: undefined };
  }

  return {
    ok: true,
    data: {
      spreadsheetId,
      spreadsheetUrl: created.spreadsheetUrl,
      sheets: params.tabs.map((t) => ({ sheetId: t.sheetId, title: t.title })),
    },
  };
}

export async function executeSpreadsheetBatchUpdate(
  accessToken: string,
  spreadsheetId: string,
  requests: any[]
): Promise<GoogleWorkspaceApiResult<any>> {
  const res = await fetch(`${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ requests }),
  });

  if (!res.ok) {
    const errText = await res.text();
    return {
      ok: false,
      errorCode: classifyWorkspaceHttpError(res.status, errText),
      errorMessage: errText,
      statusCode: res.status,
    };
  }
  return { ok: true, data: await res.json() };
}

export async function searchRowDeveloperMetadata(
  accessToken: string,
  spreadsheetId: string,
  entityId: string
): Promise<GoogleWorkspaceApiResult<DeveloperMetadataMatch[]>> {
  const res = await fetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/developerMetadata:search`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        dataFilters: [
          {
            developerMetadataLookup: {
              metadataKey: "meseid_entity_id",
              metadataValue: entityId,
              visibility: "DOCUMENT",
            },
          },
        ],
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    return {
      ok: false,
      errorCode: classifyWorkspaceHttpError(res.status, errText),
      errorMessage: errText,
      statusCode: res.status,
    };
  }

  const json = (await res.json()) as { matchedDeveloperMetadata?: any[] };
  const matches: DeveloperMetadataMatch[] = (json.matchedDeveloperMetadata || [])
    .map((m: any) => {
      const dim = m.developerMetadata?.location?.dimensionRange;
      if (!dim || dim.dimension !== "ROWS") return null;
      return {
        metadataId: m.developerMetadata.metadataId,
        metadataKey: m.developerMetadata.metadataKey,
        metadataValue: m.developerMetadata.metadataValue,
        sheetId: dim.sheetId,
        startIndex: dim.startIndex,
        endIndex: dim.endIndex,
      };
    })
    .filter(Boolean) as DeveloperMetadataMatch[];

  return { ok: true, data: matches };
}
