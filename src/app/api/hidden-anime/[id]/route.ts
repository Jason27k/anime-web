import { revalidateTag } from "next/cache";
import { eq } from "drizzle-orm";
import { CATALOG_TAG } from "@/lib/catalog";
import { hasCronSecret } from "@/lib/cron-secret";
import { ownerDb } from "@/lib/db";
import { anime, hiddenAnime } from "@/lib/schema";

// Hide an anime from the schedule (PUT) or show it again (DELETE). Called by
// scripts/hide-anime.mjs. A route rather than a direct database write so the
// cached schedule can be expired too.

type Context = { params: Promise<{ id: string }> };

async function setHidden(request: Request, { params }: Context, hide: boolean) {
  if (!hasCronSecret(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const raw = (await params).id;
  const id = Number(raw);
  // Postgres `integer` tops out at 2^31 - 1.
  if (!/^[1-9]\d*$/.test(raw) || id > 2_147_483_647) {
    return Response.json({ error: "Invalid anime id" }, { status: 400 });
  }

  const [row] = await ownerDb
    .select({ romaji: anime.titleRomaji, english: anime.titleEnglish })
    .from(anime)
    .where(eq(anime.id, id));
  if (!row) {
    return Response.json({ error: `No anime with id ${id}` }, { status: 404 });
  }

  if (hide) {
    await ownerDb
      .insert(hiddenAnime)
      .values({ animeId: id })
      .onConflictDoNothing();
  } else {
    await ownerDb.delete(hiddenAnime).where(eq(hiddenAnime.animeId, id));
  }
  revalidateTag(CATALOG_TAG, { expire: 0 });

  return Response.json({ id, title: row.english ?? row.romaji, hidden: hide });
}

export function PUT(request: Request, context: Context) {
  return setHidden(request, context, true);
}

export function DELETE(request: Request, context: Context) {
  return setHidden(request, context, false);
}
