import { adminSql } from "../../src/db/client";

export interface TestOwnerFixture {
  userId: string;
  ownerId: string;
  waBotId: string;
  tgBotId: string;
  ownerPhone: string;
}

/**
 * Mencegah test menulis atau menghapus baris di database produksi secara tidak sengaja.
 * Wajib melempar error keras jika NODE_ENV bukan 'test' atau database aktif tidak berakhiran '_test'.
 */
export async function assertSafeTestDatabase(): Promise<void> {
  if (process.env.NODE_ENV !== "test") {
    throw new Error(
      `[TEST GUARD] Ditolak berjalan di luar NODE_ENV='test' (aktif: '${process.env.NODE_ENV || "unset"}').`
    );
  }

  const dbUrl = process.env.DATABASE_URL || "";
  if (!dbUrl) {
    throw new Error("[TEST GUARD] DATABASE_URL tidak ditemukan untuk eksekusi test.");
  }

  let parsedDbName = "";
  try {
    parsedDbName = new URL(dbUrl).pathname.replace(/^\/+/, "");
  } catch {
    throw new Error("[TEST GUARD] Format DATABASE_URL tidak valid.");
  }

  if (!parsedDbName.endsWith("_test")) {
    throw new Error(
      `[TEST GUARD] DATABASE_URL harus mengarah ke database *_test yang terisolasi, bukan '${parsedDbName}'.`
    );
  }

  const [row] = await adminSql<{ current_database: string }[]>`
    SELECT current_database();
  `;
  const activeDb = row?.current_database || "";
  if (!activeDb.endsWith("_test")) {
    throw new Error(
      `[TEST GUARD] Koneksi Postgres aktif ('${activeDb}') bukan database *_test.`
    );
  }
}

/**
 * Membuat tenant owner sementara yang terisolasi untuk pengujian pipeline grup/chat.
 */
export async function createTestOwnerFixture(prefix = "test"): Promise<TestOwnerFixture> {
  await assertSafeTestDatabase();

  const nonce = `${Date.now()}${Math.floor(Math.random() * 10000)}`;
  const waBotId = `62899${nonce.slice(-8)}`;
  const tgBotId = `99${nonce.slice(-8)}`;
  const ownerPhone = `62811${nonce.slice(-8)}`;
  const email = `${prefix}_${nonce}@meseid.test`;
  const googleSub = `sub_${prefix}_${nonce}`;

  const [userRow] = await adminSql<{ id: string }[]>`
    INSERT INTO users (google_sub, email, role, status)
    VALUES (${googleSub}, ${email}, 'owner', 'active')
    RETURNING id;
  `;

  const [ownerRow] = await adminSql<{ id: string }[]>`
    INSERT INTO owners (user_id, business_name, business_type, phone, status, onboarding_completed)
    VALUES (${userRow.id}::uuid, ${`Toko ${prefix}`}, 'toko', ${ownerPhone}, 'active', true)
    RETURNING id;
  `;

  await adminSql`
    INSERT INTO bot_configs (owner_id, customer_access_mode, group_moderation_enabled)
    VALUES (${ownerRow.id}::uuid, 'open', true);
  `;

  await adminSql`
    INSERT INTO channel_connections (owner_id, channel, external_account_id, status, session_ref)
    VALUES
      (${ownerRow.id}::uuid, 'whatsapp', ${waBotId}, 'connected', ${`session_wa_${nonce}`}),
      (${ownerRow.id}::uuid, 'telegram', ${tgBotId}, 'connected', ${`session_tg_${tgBotId}`});
  `;

  return {
    userId: userRow.id,
    ownerId: ownerRow.id,
    waBotId,
    tgBotId,
    ownerPhone,
  };
}

/**
 * Menghapus seluruh data tenant uji sementara tanpa menyentuh tenant lain.
 */
export async function cleanupTestOwnerFixture(fixture: TestOwnerFixture): Promise<void> {
  await assertSafeTestDatabase();

  await adminSql`DELETE FROM inbound_messages WHERE owner_id = ${fixture.ownerId}::uuid;`;
  await adminSql`DELETE FROM channel_access_rules WHERE owner_id = ${fixture.ownerId}::uuid;`;
  await adminSql`DELETE FROM conversation_messages WHERE owner_id = ${fixture.ownerId}::uuid;`;
  await adminSql`DELETE FROM chat_logs WHERE owner_id = ${fixture.ownerId}::uuid;`;
  await adminSql`DELETE FROM unanswered_questions WHERE owner_id = ${fixture.ownerId}::uuid;`;
  await adminSql`DELETE FROM owners WHERE id = ${fixture.ownerId}::uuid;`;
  await adminSql`DELETE FROM users WHERE id = ${fixture.userId}::uuid;`;
}
