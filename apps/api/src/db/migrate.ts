import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { adminSql } from "./client";

/**
 * Deterministic execution order for the separated database schema layers,
 * followed by incremental post-v1.0.0 migrations.
 */
export const SCHEMA_STAGES = [
  "01_helpers",
  "02_tables",
  "03_views",
  "04_functions",
  "05_triggers",
  "06_security",
  "07_seeds",
  "migrations",
] as const;

const MIGRATION_LOCK_KEY = 734918203; // Stable advisory lock ID for Meseid migrations

export interface SchemaFileEntry {
  key: string;
  absolutePath: string;
  content: string;
  checksum: string;
}

export function collectSchemaFiles(baseDir = path.join(__dirname, "schema")): SchemaFileEntry[] {
  const entries: SchemaFileEntry[] = [];

  for (const stage of SCHEMA_STAGES) {
    const stageDir = path.join(baseDir, stage);
    if (!fs.existsSync(stageDir)) {
      continue;
    }

    const files = fs
      .readdirSync(stageDir)
      .filter((file) => file.endsWith(".sql"))
      .sort();

    for (const file of files) {
      const absolutePath = path.join(stageDir, file);
      const content = fs.readFileSync(absolutePath, "utf-8");
      const checksum = crypto.createHash("sha256").update(content, "utf-8").digest("hex");
      entries.push({
        key: `${stage}/${file}`,
        absolutePath,
        content,
        checksum,
      });
    }
  }

  return entries;
}

export async function runMigrations() {
  console.log(">> [Meseid Migrations] Starting modular database schema migration...");
  let lockAcquired = false;

  try {
    await adminSql`SELECT pg_advisory_lock(${MIGRATION_LOCK_KEY});`;
    lockAcquired = true;

    await adminSql`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        checksum TEXT,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `;

    await adminSql`
      ALTER TABLE schema_migrations ADD COLUMN IF NOT EXISTS checksum TEXT;
    `;

    const entries = collectSchemaFiles();
    if (entries.length === 0) {
      console.log(">> [Meseid Migrations] No schema SQL files found.");
      return;
    }

    const appliedRows = await adminSql<{ name: string; checksum: string | null }[]>`
      SELECT name, checksum FROM schema_migrations;
    `;
    const appliedMap = new Map(appliedRows.map((r) => [r.name, r.checksum]));

    let newlyApplied = 0;
    for (const entry of entries) {
      if (appliedMap.has(entry.key)) {
        const recordedChecksum = appliedMap.get(entry.key);
        if (recordedChecksum && recordedChecksum !== entry.checksum) {
          console.warn(
            `>> [Meseid Migrations] Warning: checksum drift detected for already-applied file ${entry.key}`
          );
        }
        continue;
      }

      console.log(`>> [Meseid Migrations] Applying: ${entry.key}...`);
      await adminSql.begin(async (tx) => {
        await tx.unsafe(entry.content);
        await tx`
          INSERT INTO schema_migrations (name, checksum)
          VALUES (${entry.key}, ${entry.checksum});
        `;
      });

      console.log(`>> [Meseid Migrations] Applied: ${entry.key}`);
      newlyApplied++;
    }

    if (newlyApplied === 0) {
      console.log(">> [Meseid Migrations] Database is already up to date.");
    } else {
      console.log(
        `>> [Meseid Migrations] Successfully applied ${newlyApplied} schema file(s).`
      );
    }
  } catch (err) {
    console.error(">> [Meseid Migrations] Migration failed:", err);
    throw err;
  } finally {
    if (lockAcquired) {
      await adminSql`SELECT pg_advisory_unlock(${MIGRATION_LOCK_KEY});`.catch(() => {});
    }
  }
}

if (import.meta.main) {
  runMigrations()
    .then(async () => {
      await adminSql.end();
      process.exit(0);
    })
    .catch(async () => {
      await adminSql.end();
      process.exit(1);
    });
}
