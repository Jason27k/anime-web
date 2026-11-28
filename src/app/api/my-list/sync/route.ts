import { auth } from "@clerk/nextjs/server";
import { asUser } from "@/lib/db";
import { myAnimes } from "@/lib/schema";
import { eq, and, desc } from "drizzle-orm";

type Change = {
  animeId: number;
  status?: string;
  episode?: number | null;
  action: "upsert" | "delete";
};

// POST — mobile pushes pending changes, receives full canonical list back
export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const { changes = [] }: { changes: Change[] } = await request.json();

  // Apply each change
  for (const c of changes) {
    if (c.action === "delete") {
      await asUser(userId, (db) =>
        db
          .delete(myAnimes)
          .where(
            and(eq(myAnimes.userId, userId), eq(myAnimes.animeId, c.animeId)),
          ),
      );
    } else {
      const status = c.status ?? "WATCHING";
      const episode = c.episode ?? null;
      await asUser(userId, (db) =>
        db
          .insert(myAnimes)
          .values({ userId, animeId: c.animeId, status, episode })
          .onConflictDoUpdate({
            target: [myAnimes.userId, myAnimes.animeId],
            set: { status, episode },
          }),
      );
    }
  }

  // Return full list after changes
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
