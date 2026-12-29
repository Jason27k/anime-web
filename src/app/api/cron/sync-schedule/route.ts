import { hasCronSecret } from "@/lib/cron-secret";
import { runSync } from "@/lib/sync";

// Vercel Hobby allows at most 60s. A normal run takes ~20s; runSync() stops
// calling AniList after 45s and saves what it has, so it fits.
export const maxDuration = 60;

// Vercel Cron sends GET with `Authorization: Bearer $CRON_SECRET`.
export async function GET(request: Request) {
  if (!hasCronSecret(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await runSync();
    return Response.json({ ok: true, ...result });
  } catch (err) {
    console.error("Schedule sync failed:", err);
    return Response.json(
      { ok: false, error: (err as Error).message },
      { status: 500 },
    );
  }
}
