import { Elysia, t } from "elysia";
import { listKbSheetsController } from "./controllers/list-kb-sheets.controller";
import { getKbSheetPickerConfigController } from "./controllers/get-kb-sheet-picker-config.controller";
import { inspectKbSheetController } from "./controllers/inspect-kb-sheet.controller";
import { createDriveKbSheetController } from "./controllers/create-drive-kb-sheet.controller";
import { createKbSheetController } from "./controllers/create-kb-sheet.controller";
import { updateKbSheetController } from "./controllers/update-kb-sheet.controller";
import { syncKbSheetController } from "./controllers/sync-kb-sheet.controller";
import { deleteKbSheetController } from "./controllers/delete-kb-sheet.controller";

const sourceModeSchema = t.Union([t.Literal("google_drive"), t.Literal("public_url")]);

export const kbSheetsRoutes = new Elysia({ prefix: "/kb/sheets" })
  .get("/", listKbSheetsController as any)
  .get("/picker-config", getKbSheetPickerConfigController as any)
  .post("/inspect", inspectKbSheetController as any, {
    body: t.Object({
      sourceMode: sourceModeSchema,
      spreadsheetUrlOrId: t.String({ minLength: 1 }),
      sheetName: t.Optional(t.String()),
      sheetGid: t.Optional(t.String()),
      headerRowIndex: t.Optional(t.Integer({ minimum: 1, maximum: 20 })),
    }),
  })
  .post("/create-in-drive", createDriveKbSheetController as any, {
    body: t.Object({
      title: t.String({ minLength: 1, maxLength: 160 }),
      sheetName: t.Optional(t.String({ maxLength: 80 })),
      headers: t.Optional(t.Array(t.String())),
      initialRows: t.Optional(t.Array(t.Array(t.String()))),
    }),
  })
  .post("/", createKbSheetController as any, {
    body: t.Object({
      title: t.String({ minLength: 1, maxLength: 160 }),
      category: t.Optional(t.String({ maxLength: 80 })),
      sourceMode: sourceModeSchema,
      spreadsheetUrlOrId: t.String({ minLength: 1 }),
      sheetName: t.Optional(t.String()),
      sheetGid: t.Optional(t.String()),
      headerRowIndex: t.Optional(t.Integer({ minimum: 1, maximum: 20 })),
      selectedColumns: t.Array(t.String(), { minItems: 1 }),
      isInternal: t.Optional(t.Boolean()),
      isActive: t.Optional(t.Boolean()),
      visibilityScope: t.Optional(t.Union([t.Literal("root"), t.Literal("sub_persona_only")])),
      subPersonaIds: t.Optional(t.Array(t.String())),
      aiInstructions: t.Optional(t.Union([t.String({ maxLength: 2000 }), t.Null()])),
      syncTtlSeconds: t.Optional(t.Integer({ minimum: 60, maximum: 86400 })),
    }),
  })
  .put("/:id", updateKbSheetController as any, {
    params: t.Object({ id: t.String() }),
    body: t.Object({
      title: t.Optional(t.String({ minLength: 1, maxLength: 160 })),
      category: t.Optional(t.String({ maxLength: 80 })),
      sheetName: t.Optional(t.String()),
      sheetGid: t.Optional(t.Union([t.String(), t.Null()])),
      headerRowIndex: t.Optional(t.Integer({ minimum: 1, maximum: 20 })),
      selectedColumns: t.Optional(t.Array(t.String(), { minItems: 1 })),
      isInternal: t.Optional(t.Boolean()),
      isActive: t.Optional(t.Boolean()),
      visibilityScope: t.Optional(t.Union([t.Literal("root"), t.Literal("sub_persona_only")])),
      subPersonaIds: t.Optional(t.Array(t.String())),
      aiInstructions: t.Optional(t.Union([t.String({ maxLength: 2000 }), t.Null()])),
      syncTtlSeconds: t.Optional(t.Integer({ minimum: 60, maximum: 86400 })),
    }),
  })
  .post("/:id/sync", syncKbSheetController as any, {
    params: t.Object({ id: t.String() }),
  })
  .delete("/:id", deleteKbSheetController as any, {
    params: t.Object({ id: t.String() }),
  });
