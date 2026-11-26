import { Elysia, t } from "elysia";
import { requireAdmin } from "../middleware/auth";
import {
  suspendOwnerController,
  unsuspendOwnerController,
  listAdminAuditLogsController,
} from "../modules/admin/governance";

export const adminGovernanceRoutes = new Elysia()
  .use(requireAdmin)
  .post("/owners/:ownerId/suspend", suspendOwnerController as any, {
    params: t.Object({ ownerId: t.String() }),
    body: t.Object({
      reason: t.String({ minLength: 10, maxLength: 500 }),
    }),
  })
  .post("/owners/:ownerId/unsuspend", unsuspendOwnerController as any, {
    params: t.Object({ ownerId: t.String() }),
    body: t.Object({
      reason: t.String({ minLength: 5, maxLength: 500 }),
    }),
  })
  .get("/audit-logs", listAdminAuditLogsController as any, {
    query: t.Object({
      action: t.Optional(t.String()),
      search: t.Optional(t.String()),
      page: t.Optional(t.String()),
      limit: t.Optional(t.String()),
    }),
  });
