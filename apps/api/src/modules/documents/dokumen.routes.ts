import { Elysia, t } from "elysia";
import { enforceProSubscriptionGuard } from "../../middleware/require-pro-owner";
import { getWorkspaceStatusController } from "./controllers/get-workspace-status.controller";
import { initWorkspaceController } from "./controllers/init-workspace.controller";
import { bindWorkspaceController } from "./controllers/bind-workspace.controller";
import { resyncWorkspaceController } from "./controllers/resync-workspace.controller";
import { listDocumentsController } from "./controllers/list-documents.controller";
import { exportFinanceDocumentController } from "./controllers/export-finance-document.controller";
import { downloadDocumentController } from "./controllers/download-document.controller";

export const dokumenRoutes = new Elysia({ prefix: "/dokumen" })
  .onBeforeHandle(async (ctx: any) => {
    const pathname = new URL(ctx.request.url).pathname;
    if (ctx.request.method === "GET" && pathname.endsWith("/dokumen/workspace/status")) {
      return;
    }
    return enforceProSubscriptionGuard(ctx);
  })
  .get("/workspace/status", getWorkspaceStatusController as any, {
    query: t.Object({
      fiscalYear: t.Optional(t.String()),
    }),
  })
  .post("/workspace/init", initWorkspaceController as any, {
    body: t.Optional(
      t.Object({
        fiscalYear: t.Optional(t.Integer({ minimum: 2000, maximum: 2100 })),
        forceRecreate: t.Optional(t.Boolean()),
      })
    ),
  })
  .put("/workspace/bind", bindWorkspaceController as any, {
    body: t.Object({
      fiscalYear: t.Optional(t.Integer({ minimum: 2000, maximum: 2100 })),
      driveRootFolderId: t.Optional(t.Union([t.String(), t.Null()])),
      sheet01Id: t.Optional(t.Union([t.String(), t.Null()])),
      sheet02Id: t.Optional(t.Union([t.String(), t.Null()])),
      sheet03Id: t.Optional(t.Union([t.String(), t.Null()])),
      sheet04Id: t.Optional(t.Union([t.String(), t.Null()])),
      exportFolderId: t.Optional(t.Union([t.String(), t.Null()])),
    }),
  })
  .post("/workspace/resync", resyncWorkspaceController as any, {
    body: t.Optional(
      t.Object({
        fiscalYear: t.Optional(t.Integer({ minimum: 2000, maximum: 2100 })),
        scope: t.Optional(
          t.Union([t.Literal("verify"), t.Literal("tab"), t.Literal("full")])
        ),
        tabTitle: t.Optional(t.String()),
        mode: t.Optional(
          t.Union([t.Literal("verify"), t.Literal("tab"), t.Literal("full")])
        ),
        tabName: t.Optional(t.String()),
      })
    ),
  })
  .get("/", listDocumentsController as any, {
    query: t.Optional(
      t.Object({
        kind: t.Optional(
          t.Union([
            t.Literal("laporan"),
            t.Literal("struk"),
            t.Literal("lainnya"),
            t.Literal("invoice"),
            t.Literal("quotation"),
            t.Literal("receipt"),
            t.Literal("inbound"),
          ])
        ),
        syncStatus: t.Optional(t.Union([t.Literal("current"), t.Literal("outdated")])),
        from: t.Optional(t.String()),
        to: t.Optional(t.String()),
        q: t.Optional(t.String()),
        limit: t.Optional(t.String()),
      })
    ),
  })
  .post("/export-finance", exportFinanceDocumentController as any, {
    body: t.Object({
      periodStart: t.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" }),
      periodEnd: t.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" }),
      format: t.Union([t.Literal("pdf"), t.Literal("xlsx")]),
      granularity: t.Optional(
        t.Union([
          t.Literal("auto"),
          t.Literal("daily"),
          t.Literal("weekly"),
          t.Literal("monthly"),
          t.Literal("annual"),
        ])
      ),
      reportScope: t.Optional(
        t.Union([
          t.Literal("paket_lengkap"),
          t.Literal("laba_rugi"),
          t.Literal("neraca"),
          t.Literal("buku_kas"),
          t.Literal("utang_piutang"),
        ])
      ),
      comparePreviousPeriod: t.Optional(t.Boolean()),
      includeZeroAccounts: t.Optional(t.Boolean()),
      preparedBy: t.Optional(t.String()),
      approvedBy: t.Optional(t.String()),
      cityName: t.Optional(t.String()),
      ownerNote: t.Optional(t.Union([t.String(), t.Null()])),
    }),
  })
  .get("/:id/download", downloadDocumentController as any, {
    query: t.Optional(
      t.Object({
        version: t.Optional(t.String()),
      })
    ),
  })
  .post(
    "/templates",
    async (ctx: any) =>
      (await import("./controllers/create-template-document.controller")).createTemplateDocumentController(ctx),
    {
      body: t.Object({
        templateKey: t.Union([t.Literal("invoice"), t.Literal("quotation"), t.Literal("receipt")]),
        title: t.Optional(t.String()),
        outputFormat: t.Optional(t.Union([t.Literal("pdf"), t.Literal("docx")])),
        fields: t.Record(t.String(), t.Any()),
      }),
    }
  )
  .patch(
    "/:id/fields",
    async (ctx: any) =>
      (await import("./controllers/patch-document-fields.controller")).patchDocumentFieldsController(ctx),
    {
      body: t.Object({
        fields: t.Record(t.String(), t.Any()),
        title: t.Optional(t.String()),
        outputFormat: t.Optional(t.Union([t.Literal("pdf"), t.Literal("docx")])),
        changeNote: t.Optional(t.String()),
      }),
    }
  )
  .post(
    "/:id/revert",
    async (ctx: any) =>
      (await import("./controllers/revert-document-version.controller")).revertDocumentVersionController(ctx),
    {
      body: t.Object({
        targetVersionNo: t.Integer({ minimum: 1 }),
        outputFormat: t.Optional(t.Union([t.Literal("pdf"), t.Literal("docx")])),
      }),
    }
  );
