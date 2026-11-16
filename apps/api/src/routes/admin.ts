import { Elysia } from "elysia";
import { requireAdmin } from "../middleware/auth";
import {
  getAdminOverviewController,
  syncAiModelsController,
  getAiModelsController,
  toggleAiModelController,
  listModerationLexiconsController,
  upsertModerationLexiconController,
  toggleModerationLexiconController,
  deleteModerationLexiconController,
} from "../modules/admin";

export const adminRoutes = new Elysia()
  .use(requireAdmin)
  .get("/overview", getAdminOverviewController)
  .get("/ai/models", getAiModelsController)
  .post("/ai/sync", syncAiModelsController)
  .patch("/ai/models/toggle", toggleAiModelController)
  .get("/moderation/lexicons", listModerationLexiconsController)
  .post("/moderation/lexicons", upsertModerationLexiconController)
  .patch("/moderation/lexicons/:id/toggle", toggleModerationLexiconController)
  .delete("/moderation/lexicons/:id", deleteModerationLexiconController);
