import postgres from "postgres";

const isProduction = process.env.NODE_ENV === "production";

function resolveRequiredUrl(envKey: "DATABASE_URL" | "APP_DATABASE_URL", devFallback: string): string {
  const value = process.env[envKey]?.trim();
  if (value) {
    return value.replace("@localhost:", "@127.0.0.1:");
  }
  if (isProduction) {
    throw new Error(`[Meseid DB] Missing required environment variable ${envKey} in production.`);
  }
  return devFallback;
}

const DATABASE_URL = resolveRequiredUrl(
  "DATABASE_URL",
  "postgresql://meseid:ganti-dengan-password-kuat@127.0.0.1:5432/meseid"
);
const APP_DATABASE_URL = resolveRequiredUrl(
  "APP_DATABASE_URL",
  "postgresql://meseid_app:meseid_app_secret_pass_123@127.0.0.1:5432/meseid"
);

/**
 * Superuser / Migration SQL client.
 * Connects as POSTGRES_USER with full DDL / schema alteration permissions.
 */
export const adminSql = postgres(DATABASE_URL, {
  max: 5,
  idle_timeout: 20,
  connect_timeout: 10,
});

/**
 * Runtime Application SQL client.
 * Connects strictly as 'meseid_app' (NOINHERIT, NOSUPERUSER, NOBYPASSRLS).
 */
export const appSql = postgres(APP_DATABASE_URL, {
  max: 30,
  idle_timeout: 20,
  connect_timeout: 10,
});

export type Tx = postgres.TransactionSql;

export type ContextRole =
  | "owner"
  | "admin"
  | "system"
  | "meseid_owner_ctx"
  | "meseid_admin_ctx"
  | "meseid_system_ctx";

const ALLOWED_PG_ROLES = new Set([
  "meseid_owner_ctx",
  "meseid_admin_ctx",
  "meseid_system_ctx",
]);

export interface ContextOptions {
  role: ContextRole;
  ownerId?: string | null;
  userId?: string | null;
}

/**
 * Executes a callback within a database transaction as meseid_app with a specified context role
 * (meseid_owner_ctx, meseid_admin_ctx, or meseid_system_ctx) and sets app.owner_id and app.user_id.
 */
export async function withContext<T>(
  options: ContextOptions,
  fn: (tx: Tx) => Promise<T>
): Promise<T> {
  const roleName = options.role.startsWith("meseid_")
    ? options.role
    : `meseid_${options.role}_ctx`;

  if (!ALLOWED_PG_ROLES.has(roleName)) {
    throw new Error(`[Meseid DB] Unauthorized PostgreSQL context role: ${roleName}`);
  }

  const result = await appSql.begin(async (tx) => {
    await tx.unsafe(`SET LOCAL ROLE ${roleName}`);
    await tx`SELECT set_config('app.owner_id', ${options.ownerId ?? ""}, true)`;
    await tx`SELECT set_config('app.user_id', ${options.userId ?? ""}, true)`;
    return await fn(tx);
  });
  return result as T;
}

/**
 * Executes a callback within a transaction scoped to a specific owner (tenant).
 */
export async function withOwnerContext<T>(
  ownerId: string,
  userId: string | null | undefined,
  fn: (tx: Tx) => Promise<T>
): Promise<T> {
  return withContext({ role: "owner", ownerId, userId }, fn);
}

/**
 * Executes a callback within an admin context.
 */
export async function withAdminContext<T>(
  userId: string,
  fn: (tx: Tx) => Promise<T>
): Promise<T> {
  return withContext({ role: "admin", userId }, fn);
}

/**
 * Executes a callback within a system background context (message pipeline, webhooks, scheduler).
 */
export async function withSystemContext<T>(
  fn: (tx: Tx) => Promise<T>
): Promise<T> {
  return withContext({ role: "system" }, fn);
}

export type MaintenanceProcedureCall =
  | { procedure: "sp_purge_old_logs"; args?: [retentionDays?: number] }
  | { procedure: "sp_expire_pending_actions"; args?: [] };

/**
 * Executes a maintenance stored procedure outside of a transaction block.
 */
export async function runMaintenanceProcedure(
  call: MaintenanceProcedureCall,
  client: postgres.Sql = adminSql
): Promise<void> {
  if (call.procedure === "sp_purge_old_logs") {
    const days = call.args?.[0] ?? 30;
    if (!Number.isInteger(days) || days < 0) {
      throw new Error("sp_purge_old_logs argument must be a non-negative integer");
    }
    await client`CALL sp_purge_old_logs(${days})`;
  } else if (call.procedure === "sp_expire_pending_actions") {
    await client`CALL sp_expire_pending_actions()`;
  } else {
    throw new Error(`Procedure not permitted: ${(call as any).procedure}`);
  }
}
