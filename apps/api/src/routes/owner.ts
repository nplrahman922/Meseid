import { Elysia, t } from "elysia";
import { requireOwner } from "../middleware/auth";
import {
  submitOnboardingBodySchema,
  updateGroupWelcomeBodySchema,
  updateJamOperasionalBodySchema,
  updatePersonalisasiBodySchema,
} from "./owner.schemas";
import {
  getOwnerProfileController,
  updateOwnerProfileController,
  exportOwnerAccountController,
  deleteOwnerAccountController,
  getPersonalisasiController,
  updatePersonalisasiController,
  getAvailableBotModelsController,
  simulatePersonaChatController,
  listKnowledgeBaseController,
  createKnowledgeBaseController,
  batchCreateKnowledgeBaseController,
  updateKnowledgeBaseController,
  deleteKnowledgeBaseController,
  uploadKbMediaController,
  serveKbMediaController,
  deleteKbMediaController,
  listUnansweredQuestionsController,
  resolveUnansweredQuestionController,
  kbSheetsRoutes,
  submitOnboardingController,
  getOnboardingStatusController,
  getOnboardingDetailController,
  dismissOnboardingController,
  listAccessRulesController,
  upsertAccessRuleController,
  updateGroupWelcomeController,
  toggleGlobalAccessController,
  analyzeContactBehaviorController,
  getKanalStatusController,
  listModerationStrikesController,
  listModerationLogsController,
  resetModerationStrikeController,
  syncOwnerWhatsAppGroupsController,
  getJamOperasionalController,
  updateJamOperasionalController,
  jadwalRoutes,
  berandaRoutes,
  followupRoutes,
} from "../modules/owner";
import { dokumenRoutes } from "../modules/documents";
import { keuanganRoutes } from "../modules/finance";
import { copilotRoutes } from "../modules/copilot";
import { ownerMcpRoutes } from "../modules/mcp-server";
import { ownerEventsSseController, ownerMutationRealtimePlugin } from "../modules/realtime";

export const ownerRoutes = new Elysia()
  .use(requireOwner)
  .use(ownerMutationRealtimePlugin)

  // GET /api/owner/events (SSE Real-Time Invalidation Stream)
  .get("/events", ownerEventsSseController)

  // ==========================================
  // 1. Profile Sub-Module
  // ==========================================
  // GET /api/owner/profile
  .get("/profile", getOwnerProfileController)

  // PUT /api/owner/profile
  .put(
    "/profile",
    updateOwnerProfileController,
    {
      body: t.Object({
        owner_name: t.Optional(t.String()),
        business_name: t.Optional(t.String()),
        business_type: t.Optional(t.String()),
        custom_business_type: t.Optional(t.String()),
        business_description: t.Optional(t.String()),
        phone: t.Optional(t.String()),
        timezone: t.Optional(t.String()),
      }),
    }
  )

  // GET /api/owner/account/export (UU PDP Data Portability)
  .get("/account/export", exportOwnerAccountController)

  // DELETE /api/owner/account (UU PDP Right to Erasure)
  .delete(
    "/account",
    deleteOwnerAccountController,
    {
      body: t.Object({
        confirm: t.String(),
      }),
    }
  )

  // ==========================================
  // 2. Personalisasi Sub-Module
  // ==========================================
  // GET /api/owner/personalisasi/models
  .get("/personalisasi/models", getAvailableBotModelsController)

  // GET /api/owner/personalisasi
  .get("/personalisasi", getPersonalisasiController)

  // PUT /api/owner/personalisasi
  .put("/personalisasi", updatePersonalisasiController, {
    body: updatePersonalisasiBodySchema,
  })

  // POST /api/owner/personalisasi/simulate
  .post(
    "/personalisasi/simulate",
    simulatePersonaChatController,
    {
      body: t.Object({
        persona: t.Union([t.Literal("assistant"), t.Literal("admin")]),
        message: t.String(),
      }),
    }
  )

  // ==========================================
  // 3. Knowledge Base Sub-Module
  // ==========================================
  // GET /api/owner/kb
  .get(
    "/kb",
    listKnowledgeBaseController,
    {
      query: t.Object({
        category: t.Optional(t.String()),
        is_internal: t.Optional(t.String()),
      }),
    }
  )

  // POST /api/owner/kb
  .post(
    "/kb",
    createKnowledgeBaseController,
    {
      body: t.Object({
        category: t.String(),
        title: t.String(),
        content: t.String(),
        is_internal: t.Optional(t.Boolean()),
        send_as_separate_bubble: t.Optional(t.Boolean()),
      }),
    }
  )

  // POST /api/owner/kb/batch
  .post(
    "/kb/batch",
    batchCreateKnowledgeBaseController,
    {
      body: t.Object({
        items: t.Array(
          t.Object({
            category: t.String(),
            title: t.String(),
            content: t.String(),
            is_internal: t.Optional(t.Boolean()),
            send_as_separate_bubble: t.Optional(t.Boolean()),
          })
        ),
      }),
    }
  )

  // GET /api/owner/kb/unanswered
  .get(
    "/kb/unanswered",
    listUnansweredQuestionsController,
    {
      query: t.Object({
        resolved: t.Optional(t.String()),
      }),
    }
  )

  // PUT /api/owner/kb/unanswered/:id/resolve
  .put(
    "/kb/unanswered/:id/resolve",
    resolveUnansweredQuestionController,
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Optional(
        t.Object({
          resolved_by_kb_id: t.Optional(t.String()),
        })
      ),
    }
  )

  // Live Spreadsheet KB Sub-Routes (dipasang sebelum /kb/:id agar path /kb/sheets/* tidak tertangkap :id)
  .use(kbSheetsRoutes)

  // PUT /api/owner/kb/:id
  .put(
    "/kb/:id",
    updateKnowledgeBaseController,
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Object({
        category: t.Optional(t.String()),
        title: t.Optional(t.String()),
        content: t.Optional(t.String()),
        is_internal: t.Optional(t.Boolean()),
        send_as_separate_bubble: t.Optional(t.Boolean()),
      }),
    }
  )

  // DELETE /api/owner/kb/:id
  .delete(
    "/kb/:id",
    deleteKnowledgeBaseController,
    {
      params: t.Object({
        id: t.String(),
      }),
    }
  )

  // POST /api/owner/kb/:id/media (upload foto lampiran KB)
  .post(
    "/kb/:id/media",
    uploadKbMediaController,
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Any(),
    }
  )

  // GET /api/owner/kb/:id/media/:mediaId (preview gambar terautentikasi)
  .get(
    "/kb/:id/media/:mediaId",
    serveKbMediaController,
    {
      params: t.Object({
        id: t.String(),
        mediaId: t.String(),
      }),
    }
  )

  // DELETE /api/owner/kb/:id/media/:mediaId (hapus foto lampiran KB)
  .delete(
    "/kb/:id/media/:mediaId",
    deleteKbMediaController,
    {
      params: t.Object({
        id: t.String(),
        mediaId: t.String(),
      }),
    }
  )

  // ==========================================
  // 4. Onboarding Sub-Module
  // ==========================================
  // POST /api/owner/onboarding
  .post(
    "/onboarding",
    submitOnboardingController,
    {
      body: submitOnboardingBodySchema,
    }
  )

  // GET /api/owner/onboarding-status
  .get("/onboarding-status", getOnboardingStatusController)

  // GET /api/owner/onboarding-detail (Pre-fill Overview UI)
  .get("/onboarding-detail", getOnboardingDetailController)
  // GET /api/owner/onboarding/detail (Alias URL)
  .get("/onboarding/detail", getOnboardingDetailController)

  // POST /api/owner/onboarding/dismiss (Tutup tawaran onboarding pertama kali)
  .post("/onboarding/dismiss", dismissOnboardingController)

  // ==========================================
  // 5. Kanal & Access Control Sub-Module
  // ==========================================
  // GET /api/owner/kanal/status
  .get("/kanal/status", getKanalStatusController)

  // GET /api/owner/kanal/access-rules
  .get("/kanal/access-rules", listAccessRulesController)

  // POST /api/owner/kanal/sync-whatsapp-groups
  .post("/kanal/sync-whatsapp-groups", syncOwnerWhatsAppGroupsController)

  // PUT /api/owner/kanal/access-rules
  .put(
    "/kanal/access-rules",
    upsertAccessRuleController,
    {
      body: t.Object({
        channel: t.Union([t.Literal("whatsapp"), t.Literal("telegram")]),
        target_type: t.Union([t.Literal("number"), t.Literal("group")]),
        target_id: t.String(),
        target_name: t.Optional(t.String()),
        custom_label: t.Optional(t.String()),
        status: t.Optional(t.Union([t.Literal("active"), t.Literal("disabled"), t.Literal("blocked")])),
        persona_mode: t.Optional(t.Union([t.Literal("assistant"), t.Literal("admin")])),
        trigger_mode: t.Optional(t.Union([t.Literal("mention_or_reply"), t.Literal("always")])),
      }),
    }
  )

  // PUT /api/owner/kanal/groups/:id/welcome
  .put("/kanal/groups/:id/welcome", updateGroupWelcomeController, {
    body: updateGroupWelcomeBodySchema,
  })

  // PUT /api/owner/kanal/global-access
  .put(
    "/kanal/global-access",
    toggleGlobalAccessController,
    {
      body: t.Object({
        mode: t.Union([t.Literal("open"), t.Literal("whitelist")]),
      }),
    }
  )

  // POST /api/owner/kanal/analyze-behavior
  .post(
    "/kanal/analyze-behavior",
    analyzeContactBehaviorController,
    {
      body: t.Object({
        channel: t.Union([t.Literal("whatsapp"), t.Literal("telegram")]),
        target_id: t.String(),
        target_type: t.Optional(t.Union([t.Literal("number"), t.Literal("group")])),
        model_id: t.Optional(t.String()),
      }),
    }
  )

  // GET /api/owner/kanal/moderation/strikes
  .get("/kanal/moderation/strikes", listModerationStrikesController)

  // GET /api/owner/kanal/moderation/logs
  .get("/kanal/moderation/logs", listModerationLogsController)

  // DELETE /api/owner/kanal/moderation/strikes/:id
  .delete("/kanal/moderation/strikes/:id", resetModerationStrikeController)

  // ==========================================
  // 6. Jam Operasional Sub-Module
  // ==========================================
  // GET /api/owner/jam-operasional
  .get("/jam-operasional", getJamOperasionalController)

  // PUT /api/owner/jam-operasional
  .put("/jam-operasional", updateJamOperasionalController, {
    body: updateJamOperasionalBodySchema,
  })

  // ==========================================
  // 7. Jadwal & Scheduling Sub-Module
  // ==========================================
  .use(jadwalRoutes)
  // ==========================================
  // 8. Dokumen & Pembukuan Workspace Sub-Module
  // ==========================================
  .use(dokumenRoutes)
  // ==========================================
  // 9. Keuangan, Subledger & Aset Tetap Sub-Module
  // ==========================================
  .use(keuanganRoutes)
  // ==========================================
  // 10. Ringkasan Beranda Dashboard
  // ==========================================
  .use(berandaRoutes)
  // ==========================================
  // 11. Asisten Copilot AI Sidebar & Meseid MCP Token Management (Khusus Pro)
  // ==========================================
  .use(copilotRoutes)
  .use(ownerMcpRoutes)
  .use(followupRoutes);
