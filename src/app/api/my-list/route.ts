import { auth } from "@clerk/nextjs/server";
import { asUser } from "@/lib/db";
import { myAnimes } from "@/lib/schema";
import { eq, desc } from "drizzle-orm";

// GET — full list for the authenticated user
export async function GET() {
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const rows = await asUser(userId, (db) =>
    db
      .select()
      .from(myAnimes)
      .where(eq(myAnimes.userId, userId))
      .orderBy(desc(myAnimes.createdAt)),
  );

  return Response.json({
    entries: rows.map((r) => ({
      animeId: r.animeId,
      status: r.status,
      episode: r.episode,
      createdAt: r.createdAt.toISOString(),
    })),
  });
}

// POST — upsert a single entry (used by web or mobile for one-off saves)
export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const { animeId, status, episode } = await request.json();

  await asUser(userId, (db) =>
    db
      .insert(myAnimes)
      .values({ userId, animeId, status, episode })
      .onConflictDoUpdate({
        target: [myAnimes.userId, myAnimes.animeId],
        set: { status, episode },
      }),
  );

  return Response.json({ success: true });
}
