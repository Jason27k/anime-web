import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "./schema";

/**
 * Owner connection — BYPASSES row-level security.
 * Use directly only for the public catalog (anime, airing_episode) and the
 * sync job. For `my_animes`, always go through `asUser()`.
 */
export const ownerDb = drizzle(neon(process.env.DATABASE_URL!), { schema });

type Db = typeof ownerDb;

/**
 * Run one query as a specific user, with RLS enforced by Postgres.
 *
 * In a single transaction: put the user id where `auth.user_id()`
 * (pg_session_jwt) reads it, drop to the `authenticated` role, run the query.
 * The policies on `my_animes` then limit rows to that user even if the query
 * itself forgets a `user_id` filter.
 *
 * `userId` MUST come from Clerk's server-side `auth()` (which verifies the
 * session). We don't ask Neon to verify the JWT itself: the Neon RLS JWT
 * path ("jwk not found" with providers added via the Data API settings) is
 * folded into the Data API now, and this keeps auth independent of it.
 *
 * Build the query from the `db` argument and return it un-awaited; it only
 * executes inside the batch.
 */
export async function asUser<T extends BatchItem<"pg">>(
  userId: string,
  build: (db: Db) => T,
): Promise<T["_"]["result"]> {
  const claims = JSON.stringify({ sub: userId });
  const [, , result] = await ownerDb.batch([
    ownerDb.execute(
      sql`select set_config('request.jwt.claims', ${claims}, true)`,
    ),
    ownerDb.execute(sql`set local role authenticated`),
    build(ownerDb),
  ]);
  return result;
}
