import { Elysia, t } from "elysia";
import {
  assignSubPersonaTargetsBodySchema,
  createSubPersonaBodySchema,
  syncSubPersonaKbBodySchema,
  updateSubPersonaBodySchema,
} from "./sub-persona.schemas";
import { getPersonaFactorTreeController } from "./controllers/get-persona-factor-tree.controller";
import { listSubPersonasController } from "./controllers/list-sub-personas.controller";
import { createSubPersonaController } from "./controllers/create-sub-persona.controller";
import { updateSubPersonaController } from "./controllers/update-sub-persona.controller";
import { deleteSubPersonaController } from "./controllers/delete-sub-persona.controller";
import { syncSubPersonaKbController } from "./controllers/sync-sub-persona-kb.controller";
import { assignTargetsToSubPersonaController } from "./controllers/assign-targets-to-sub-persona.controller";

export const subPersonaRoutes = new Elysia({ prefix: "/personalisasi/sub-personas" })
  .get("/tree", getPersonaFactorTreeController as any)
  .get("/", listSubPersonasController as any, {
    query: t.Object({
      parent_persona: t.Optional(t.Union([t.Literal("assistant"), t.Literal("admin")])),
    }),
  })
  .post("/", createSubPersonaController as any, {
    body: createSubPersonaBodySchema,
  })
  .put("/:id", updateSubPersonaController as any, {
    params: t.Object({ id: t.String() }),
    body: updateSubPersonaBodySchema,
  })
  .delete("/:id", deleteSubPersonaController as any, {
    params: t.Object({ id: t.String() }),
  })
  .put("/:id/kb", syncSubPersonaKbController as any, {
    params: t.Object({ id: t.String() }),
    body: syncSubPersonaKbBodySchema,
  })
  .put("/:id/targets", assignTargetsToSubPersonaController as any, {
    params: t.Object({ id: t.String() }),
    body: assignSubPersonaTargetsBodySchema,
  });
