import { Elysia, t } from "elysia";
import { getCopilotStatusController } from "./controllers/get-copilot-status.controller";
import { listCopilotThreadsController } from "./controllers/list-threads.controller";
import { createCopilotThreadController } from "./controllers/create-thread.controller";
import { getCopilotThreadDetailController } from "./controllers/get-thread-detail.controller";
import { deleteCopilotThreadController } from "./controllers/delete-thread.controller";
import { sendCopilotMessageController } from "./controllers/send-message.controller";
import { approveCopilotProposalController } from "./controllers/approve-proposal.controller";
import { rejectCopilotProposalController } from "./controllers/reject-proposal.controller";
import { revertCopilotProposalController } from "./controllers/revert-proposal.controller";

export const copilotRoutes = new Elysia({ prefix: "/copilot" })
  .get("/status", getCopilotStatusController as any)
  .get("/threads", listCopilotThreadsController as any, {
    query: t.Optional(t.Object({ q: t.Optional(t.String()) })),
  })
  .post("/threads", createCopilotThreadController as any, {
    body: t.Optional(
      t.Object({
        title: t.Optional(t.String()),
        activeTabHint: t.Optional(t.Union([t.String(), t.Null()])),
      })
    ),
  })
  .get("/threads/:threadId", getCopilotThreadDetailController as any, {
    params: t.Object({ threadId: t.String() }),
  })
  .delete("/threads/:threadId", deleteCopilotThreadController as any, {
    params: t.Object({ threadId: t.String() }),
  })
  .post("/threads/:threadId/messages", sendCopilotMessageController as any, {
    params: t.Object({ threadId: t.String() }),
    body: t.Object({
      content: t.String({ minLength: 0, maxLength: 4000 }),
      activeTab: t.Optional(t.Union([t.String(), t.Null()])),
      attachment: t.Optional(
        t.Union([
          t.Object({
            fileName: t.String({ minLength: 1, maxLength: 240 }),
            mimeType: t.Optional(t.String({ maxLength: 160 })),
            dataBase64: t.String({ minLength: 1, maxLength: 15_000_000 }),
          }),
          t.Null(),
        ])
      ),
    }),
  })
  .post("/proposals/:proposalId/approve", approveCopilotProposalController as any, {
    params: t.Object({ proposalId: t.String() }),
  })
  .post("/proposals/:proposalId/reject", rejectCopilotProposalController as any, {
    params: t.Object({ proposalId: t.String() }),
  })
  .post("/proposals/:proposalId/revert", revertCopilotProposalController as any, {
    params: t.Object({ proposalId: t.String() }),
  });
