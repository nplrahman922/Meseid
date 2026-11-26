import { Elysia } from "elysia";
import { getBerandaSummaryController } from "./controllers/get-beranda-summary.controller";

export const berandaRoutes = new Elysia({ prefix: "/beranda" })
  .get("/summary", getBerandaSummaryController as any);
