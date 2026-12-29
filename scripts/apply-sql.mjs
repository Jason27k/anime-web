// Run a SQL file against DATABASE_URL (owner role) in a single transaction.
//
//   node --env-file=.env.local scripts/apply-sql.mjs drizzle/0001_catalog_and_rls.sql
//   npm run db:grants
//
// Drizzle migration files are split on `--> statement-breakpoint`; plain SQL
// files on `;` (so no $$ function bodies in those).
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";

const file = process.argv[2];
if (!file) throw new Error("usage: apply-sql.mjs <file.sql>");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");

const BREAKPOINT = "--> statement-breakpoint";
const raw = readFileSync(file, "utf8");
const separator = raw.includes(BREAKPOINT) ? BREAKPOINT : ";";
// Strip whole-line comments first (they may contain `;`), keeping breakpoints.
const text = raw
  .replaceAll(BREAKPOINT, "\n" + BREAKPOINT + "\n")
  .split("\n")
  .filter((line) => line.trim() === BREAKPOINT || !line.trim().startsWith("--"))
  .join("\n");
const statements = text
  .split(separator)
  .map((s) => s.trim())
  .filter(Boolean);

const host = new URL(process.env.DATABASE_URL).hostname.split(".")[0];
console.log(
  `Applying ${statements.length} statements from ${file} to ${host} …`,
);

const sql = neon(process.env.DATABASE_URL);
await sql.transaction(statements.map((s) => sql.query(s)));
console.log("done");
