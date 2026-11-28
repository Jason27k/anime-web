import { auth } from "@clerk/nextjs/server";
import { asUser } from "@/lib/db";
import { myAnimes } from "@/lib/schema";
import { eq, and } from "drizzle-orm";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ animeId: string }> },
) {
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const { animeId: raw } = await params;
  const animeId = parseInt(raw);
  if (isNaN(animeId))
    return Response.json({ error: "Invalid ID" }, { status: 400 });

  await asUser(userId, (db) =>
    db
      .delete(myAnimes)
      .where(and(eq(myAnimes.userId, userId), eq(myAnimes.animeId, animeId))),
  );

  return Response.json({ success: true });
}
