import { timingSafeEqual } from "node:crypto";
import { runSync } from "@/lib/sync";

// The sync paces AniList requests (~2s apart), so a full run takes ~1 min.
// 300s is the Vercel Hobby ceiling.
export const maxDuration = 300;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

// Vercel Cron sends GET with `Authorization: Bearer $CRON_SECRET`.
export async function GET(request: Request) {
  if (!authorized(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await runSync();
    return Response.json({ ok: true, ...result });
  } catch (err) {
    console.error("Schedule sync failed:", err);
    return Response.json(
      { ok: false, error: (err as Error).message },
      { status: 500 }
    );
  }
}
