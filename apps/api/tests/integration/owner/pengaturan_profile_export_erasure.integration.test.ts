import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { adminSql } from "../../../src/db/client";
import { app } from "../../../src/index";
import { signSession } from "../../../src/lib/session";
import { getKbMediaStorageRoot } from "../../../src/modules/owner/kb/storage/kb-media-storage.helper";

describe("Pengaturan Owner: Profil Owner/Usaha, Ekspor Data UU PDP (.zip), & Penghapusan Akun", () => {
  const prevKbRoot = process.env.KB_MEDIA_STORAGE_ROOT;
  const testEmail = `pengaturan.test.${Date.now()}@test.id`;
  const testGoogleSub = `google-sub-pengaturan-${Date.now()}`;
  let testUserId = "";
  let testOwnerId = "";
  let testToken = "";
  let testMediaDir = "";

  beforeAll(async () => {
    process.env.KB_MEDIA_STORAGE_ROOT = path.join(os.tmpdir(), `meseid-kb-test-${Date.now()}`);
    const [u] = await adminSql<{ id: string }[]>`
      INSERT INTO users (google_sub, email, role, status)
      VALUES (${testGoogleSub}, ${testEmail}, 'owner', 'active')
      RETURNING id;
    `;
    const [o] = await adminSql<{ id: string }[]>`
      INSERT INTO owners (user_id, owner_name, business_name, business_type, timezone, status, onboarding_completed)
      VALUES (${u.id}, 'Nama Awal', 'Warung Uji Pengaturan', 'lainnya', 'Asia/Makassar', 'active', true)
      RETURNING id;
    `;
    testUserId = u.id;
    testOwnerId = o.id;
    testToken = signSession({
      userId: testUserId,
      ownerId: testOwnerId,
      role: "owner",
      email: testEmail,
    });

    await adminSql`
      INSERT INTO knowledge_base (owner_id, category, title, content)
      VALUES (${testOwnerId}, 'faq', 'Jam Buka Uji', 'Buka setiap hari 08:00-20:00');
    `;

    testMediaDir = path.resolve(getKbMediaStorageRoot(), testOwnerId);
    await fs.mkdir(testMediaDir, { recursive: true });
    await fs.writeFile(path.join(testMediaDir, "poster.txt"), "dummy-media-bytes");
  });

  afterAll(async () => {
    if (testOwnerId) {
      await adminSql`SELECT delete_owner_data(${testOwnerId}::uuid);`.catch(() => {});
    }
    if (testUserId) {
      await adminSql`DELETE FROM users WHERE id = ${testUserId}::uuid;`.catch(() => {});
    }
    if (testMediaDir) {
      await fs.rm(testMediaDir, { recursive: true, force: true }).catch(() => {});
    }
    if (prevKbRoot === undefined) {
      delete process.env.KB_MEDIA_STORAGE_ROOT;
    } else {
      process.env.KB_MEDIA_STORAGE_ROOT = prevKbRoot;
    }
  });

  it("1. PUT /api/owner/profile memperbarui owner_name, phone, & custom_business_type secara nyata", async () => {
    const putRes = await app.handle(
      new Request("http://localhost/api/owner/profile", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${testToken}`,
        },
        body: JSON.stringify({
          owner_name: "Tuan Rahman",
          business_name: "Meseid Uji Export",
          business_type: "lainnya",
          custom_business_type: "SaaS Automation",
          business_description: "Samarinda, Kalimantan Timur",
          phone: "6281385266775",
          timezone: "Asia/Singapore",
        }),
      })
    );
    expect(putRes.status).toBe(200);
    const putJson = (await putRes.json()) as any;
    expect(putJson.owner.owner_name).toBe("Tuan Rahman");
    expect(putJson.owner.custom_business_type).toBe("SaaS Automation");
    expect(putJson.owner.phone).toBe("6281385266775");

    const getRes = await app.handle(
      new Request("http://localhost/api/owner/profile", {
        headers: { Authorization: `Bearer ${testToken}` },
      })
    );
    expect(getRes.status).toBe(200);
    const getJson = (await getRes.json()) as any;
    expect(getJson.owner.owner_name).toBe("Tuan Rahman");
    expect(getJson.owner.business_name).toBe("Meseid Uji Export");
  });

  it("2. GET /api/owner/account/export menghasilkan arsip .zip valid berisi data terisolasi owner", async () => {
    const res = await app.handle(
      new Request("http://localhost/api/owner/account/export", {
        headers: { Authorization: `Bearer ${testToken}` },
      })
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/zip");
    expect(res.headers.get("content-disposition")).toContain(".zip");

    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(bytes.length).toBeGreaterThan(100);
    // PKZIP local file header magic bytes: PK\x03\x04
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);

    const asciiText = Buffer.from(bytes).toString("latin1");
    expect(asciiText).toContain("manifest.json");
    expect(asciiText).toContain("profile.json");
    expect(asciiText).toContain("knowledge_base.json");
    expect(asciiText).toContain("finance.json");
  });

  it("3. DELETE /api/owner/account menerima frasa konfirmasi 'HAPUS <NAMA_USAHA>' dan membersihkan DB + file lokal", async () => {
    const wrongRes = await app.handle(
      new Request("http://localhost/api/owner/account", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${testToken}`,
        },
        body: JSON.stringify({ confirm: "HAPUS SALAH" }),
      })
    );
    expect(wrongRes.status).toBe(400);

    const delRes = await app.handle(
      new Request("http://localhost/api/owner/account", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${testToken}`,
        },
        body: JSON.stringify({ confirm: "HAPUS MESEID UJI EXPORT" }),
      })
    );
    expect(delRes.status).toBe(200);
    const delJson = (await delRes.json()) as any;
    expect(delJson.status).toBe("ok");

    const remainingOwners = await adminSql`SELECT id FROM owners WHERE id = ${testOwnerId}::uuid;`;
    expect(remainingOwners.length).toBe(0);

    const remainingUsers = await adminSql`SELECT id FROM users WHERE id = ${testUserId}::uuid;`;
    expect(remainingUsers.length).toBe(0);

    let dirExists = true;
    try {
      await fs.access(testMediaDir);
    } catch {
      dirExists = false;
    }
    expect(dirExists).toBe(false);
    testOwnerId = "";
    testUserId = "";
  });
});
