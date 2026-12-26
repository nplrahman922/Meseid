import { adminSql } from "./client";
import { SEED_IDS } from "./dev-seeds/seed-ids";
import { cleanupExistingDemoSeeds, seedDemoUsersAndBilling } from "./dev-seeds/seed-owners";
import { seedDemoFinance } from "./dev-seeds/seed-finance";
import { seedDemoOperations } from "./dev-seeds/seed-operations";

export { SEED_IDS };

function assertNonProductionAndLocal() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Cannot run seed script in production environment (NODE_ENV=production)!");
  }
  const dbUrl = process.env.DATABASE_URL || "";
  try {
    const parsed = new URL(dbUrl);
    const host = parsed.hostname.toLowerCase();
    const allowed = ["localhost", "127.0.0.1", "postgres", "::1", "0.0.0.0"];
    if (!allowed.includes(host)) {
      throw new Error(`Cannot run seed script on non-local host: ${host}`);
    }
  } catch (err: any) {
    if (err.message.includes("non-local")) throw err;
  }
}

export async function runSeed() {
  assertNonProductionAndLocal();
  console.log(">> [Meseid Seed] Starting idempotent dev database seeding...");

  await adminSql.begin(async (tx) => {
    const plans = await tx<{ id: string; name: string }[]>`
      SELECT id, name FROM plans WHERE name IN ('gratis', 'pro');
    `;
    const gratisPlan = plans.find((p) => p.name === "gratis");
    const proPlan = plans.find((p) => p.name === "pro");

    if (!gratisPlan || !proPlan) {
      throw new Error("Required plans 'gratis' and 'pro' not found. Run migrations first.");
    }

    await cleanupExistingDemoSeeds(tx);
    await seedDemoUsersAndBilling(tx, gratisPlan.id, proPlan.id);
    await seedDemoFinance(tx);
    await seedDemoOperations(tx);
  });

  console.log(">> [Meseid Seed] Successfully seeded dev demo data.");
}

if (import.meta.main) {
  runSeed()
    .then(async () => {
      await adminSql.end();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error(">> [Meseid Seed] Seeding failed:", err);
      await adminSql.end();
      process.exit(1);
    });
}
