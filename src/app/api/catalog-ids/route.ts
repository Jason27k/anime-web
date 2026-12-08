import { getCatalogIds } from "@/lib/catalog";

// The catalog's anime ids, for the proxy's unknown-id check (src/proxy.ts).
// Prerendered and tagged `catalog`, so it is one cached entry that each sync
// refreshes, and fetching it never reaches the database.
export async function GET() {
  return Response.json(await getCatalogIds());
}
