import { afterAll, describe, expect, it } from "bun:test";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  assertValidKbImage,
  deleteKbMediaBinary,
  MAX_KB_MEDIA_BYTES,
  readKbMediaBinary,
  saveKbMediaBinary,
} from "../../../src/modules/owner/kb/storage/kb-media-storage.helper";
import { uploadKbMediaAction } from "../../../src/modules/owner/kb/actions/upload-kb-media.action";
import { listKnowledgeBase } from "../../../src/modules/owner/kb/actions/list-kb.action";
import { PromptEngine } from "../../../src/adapters/ai/prompts/prompt-engine";
import { extractChatResponse } from "../../../src/adapters/ai/extractor/chat-extractor";

const testStorageRoot = join(tmpdir(), `meseid-kb-media-test-${Date.now()}`);
const prevRoot = process.env.KB_MEDIA_STORAGE_ROOT;
process.env.KB_MEDIA_STORAGE_ROOT = testStorageRoot;

afterAll(() => {
  if (prevRoot === undefined) delete process.env.KB_MEDIA_STORAGE_ROOT;
  else process.env.KB_MEDIA_STORAGE_ROOT = prevRoot;
  try {
    rmSync(testStorageRoot, { recursive: true, force: true });
  } catch {}
});

describe("Knowledge Base Foto & Caption AI-First", () => {
  const ownerId = "11111111-1111-4111-8111-111111111111";
  const kbId = "22222222-2222-4222-8222-222222222222";

  it("1. Skema knowledge_base_media mematuhi RLS multi-tenant & batas ukuran 5 MB", () => {
    const tableSqlPath = resolve(__dirname, "../../../src/db/schema/02_tables/01_tenancy.sql");
    const triggerSqlPath = resolve(__dirname, "../../../src/db/schema/05_triggers/all_triggers.sql");
    const securitySqlPath = resolve(__dirname, "../../../src/db/schema/06_security/01_tenancy_and_finance_rls.sql");
    expect(existsSync(tableSqlPath)).toBe(true);
    expect(existsSync(triggerSqlPath)).toBe(true);
    expect(existsSync(securitySqlPath)).toBe(true);
    const tableSql = readFileSync(tableSqlPath, "utf-8");
    const triggerSql = readFileSync(triggerSqlPath, "utf-8");
    const securitySql = readFileSync(securitySqlPath, "utf-8");
    expect(tableSql).toContain("CREATE TABLE IF NOT EXISTS knowledge_base_media");
    expect(tableSql).toContain("5242880");
    expect(triggerSql).toContain("'knowledge_base_media'::regclass");
    expect(securitySql).toContain("'knowledge_base_media'::regclass");
    expect(securitySql).toContain("meseid_owner_ctx");
  });

  it("2. Storage helper memvalidasi MIME gambar, ukuran <= 5MB, isolasi tenant & anti path-traversal", async () => {
    expect(() => assertValidKbImage("application/pdf", new Uint8Array([1, 2, 3]))).toThrow();
    expect(() =>
      assertValidKbImage("image/png", new Uint8Array(MAX_KB_MEDIA_BYTES + 1))
    ).toThrow();

    const samplePng = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const saved = await saveKbMediaBinary({
      ownerId,
      kbId,
      fileName: "../../poster kelas.png",
      mimeType: "image/png",
      bytes: samplePng,
    });
    expect(saved.storageKey.startsWith(`${kbId}/`)).toBe(true);
    const readBack = await readKbMediaBinary(ownerId, saved.storageKey);
    expect(readBack).toEqual(samplePng);
    await expect(readKbMediaBinary(ownerId, "../other/secret.png")).rejects.toThrow();
    await deleteKbMediaBinary(ownerId, saved.storageKey);
  });

  it("3. uploadKbMediaAction & listKnowledgeBase mengelola lampiran media maks 3 foto per entri", async () => {
    let inserted = 0;
    const mediaRows: any[] = [];
    const mockTx: any = (strings: TemplateStringsArray) => {
      const q = strings.join("?");
      if (q.includes("SELECT id FROM knowledge_base")) return [{ id: kbId }];
      if (q.includes("SELECT count(*)")) return [{ cnt: inserted }];
      if (q.includes("INSERT INTO knowledge_base_media")) {
        inserted += 1;
        const row = { id: `media-${inserted}`, owner_id: ownerId, kb_id: kbId, file_name: "poster.jpg", mime_type: "image/jpeg", storage_key: `${kbId}/p.jpg`, byte_size: 4, sort_order: inserted - 1 };
        mediaRows.push(row);
        return [row];
      }
      if (q.includes("to_regclass")) return [{ exists: "knowledge_base_media" }];
      if (q.includes("FROM knowledge_base_media")) return mediaRows;
      if (q.includes("FROM knowledge_base")) return [{ id: kbId, owner_id: ownerId, category: "Produk", title: "Paket Kelas", content: "Mulai 250k", is_internal: false }];
      return [];
    };

    for (let i = 0; i < 3; i++) {
      const row = await uploadKbMediaAction(mockTx, ownerId, kbId, {
        fileName: `poster-${i}.jpg`,
        mimeType: "image/jpeg",
        bytes: new Uint8Array([255, 216, 255, 224]),
        altDescription: "Poster paket kelas",
      });
      expect(row.kb_id).toBe(kbId);
    }
    const list = await listKnowledgeBase(mockTx, ownerId);
    expect(list[0].media?.length).toBe(3);

    await expect(
      uploadKbMediaAction(mockTx, ownerId, kbId, {
        fileName: "poster-4.jpg",
        mimeType: "image/jpeg",
        bytes: new Uint8Array([255, 216, 255, 224]),
      })
    ).rejects.toThrow(/Maksimal 3/);
  });

  it("4. PromptEngine menyertakan panduan kb_media_ids di mode admin & assistant HANYA saat hasKbMedia=true", () => {
    const withMediaAdmin = PromptEngine.compileSystemPrompt({
      persona: "admin",
      businessContext: { businessName: "Kelas AI", hasKbMedia: true, knowledgeBaseContext: "• [PRODUK] Paket Kelas [KB_MEDIA_ID: abc]: Rp 250k" },
    });
    const withoutMediaAdmin = PromptEngine.compileSystemPrompt({
      persona: "admin",
      businessContext: { businessName: "Kelas AI", hasKbMedia: false, knowledgeBaseContext: "• [FAQ] Buka jam 9" },
    });
    expect(withMediaAdmin).toContain("LAMPIRAN FOTO KNOWLEDGE BASE");
    expect(withMediaAdmin).toContain("kb_media_ids");
    expect(withoutMediaAdmin).not.toContain("LAMPIRAN FOTO KNOWLEDGE BASE");
  });

  it("5. extractChatResponse mengekstrak & menduplikasi bersih kb_media_ids pada persona admin & assistant", async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          id: "resp-kb-media",
          model: "google/gemini-3.8-flash",
          choices: [{
            message: {
              role: "assistant",
              content: JSON.stringify({
                reply: "Ini daftar paket harga kelas kami ya Kak!",
                intent: "inquiry",
                sentiment: "positive",
                summary: "Info paket harga kelas beserta poster",
                kb_media_ids: [kbId, kbId],
              }),
            },
            finish_reason: "stop",
          }],
          usage: { prompt_tokens: 100, completion_tokens: 40, total_tokens: 140 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )) as any;

    try {
      const res = await extractChatResponse(
        "Bang ada list paket harga kelas?",
        "admin",
        { businessName: "Kelas AI", hasKbMedia: true },
        "google/gemini-3.8-flash",
        { providerConfig: { baseUrl: "https://ai-gateway.vercel.sh/v1", apiKey: "test-db-key" } }
      );
      expect(res.kb_media_ids).toEqual([kbId]);
      expect(res.reply).toContain("paket harga kelas");
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
