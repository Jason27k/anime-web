"use server";

import { auth } from "@clerk/nextjs/server";
import { connection } from "next/server";
import { revalidatePath } from "next/cache";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { asUser } from "@/lib/db";
import { airingEpisode, anime, myAnimes } from "@/lib/schema";
import type { Anime } from "@/utils/myAnimeTypes";
import type { MediaSeason } from "@/utils/anilistTypes";
import type { AnimeStatus, MyListEntry, MyListStats } from "@/lib/api-client";

// Every list query runs through asUser(): Postgres' `authenticated` role with
// RLS scoped to the Clerk-verified user id. The explicit `user_id = ?`
// filters stay as defence in depth and to use the (user_id, anime_id) index.

async function getUserId(): Promise<string | null> {
  const { userId } = await auth();
  return userId ?? null;
}

/**
 * getUserId() for list reads: first waits for a real request.
 *
 * With Partial Prefetching, a <Link> prefetches the route's App Shell, which
 * renders session UI (anything after `auth()`, which reads cookies). Without
 * this, that render started the list query and then cancelled it when the
 * shell was done, so each prefetch by a signed-in user logged
 * HANGING_PROMISE_REJECTION and could wake Neon for nothing. `connection()`
 * keeps the query out of prerenders and prefetches; it runs on navigation.
 */
async function getUserIdForRead(): Promise<string | null> {
  await connection();
  return getUserId();
}

/**
 * A request aborted because its render was thrown away. In `next dev` with
 * Cache Components, a "use cache" miss abandons the first render and restarts
 * it once the cache is warm, aborting that render's in-flight queries. A
 * prerender that finishes first rejects its pending fetches with the digest
 * HANGING_PROMISE_REJECTION. The result is discarded either way, so it isn't
 * worth logging as a failure.
 */
function isAbort(error: unknown): boolean {
  type E = { name?: string; digest?: string };
  const e = error as (E & { sourceError?: E }) | null;
  return [e, e?.sourceError].some(
    (x) =>
      x?.name === "AbortError" || x?.digest === "HANGING_PROMISE_REJECTION",
  );
}

function logUnlessAborted(message: string, error: unknown) {
  if (!isAbort(error)) console.error(message, error);
}

function revalidateListPages(animeId?: number) {
  if (animeId !== undefined) revalidatePath(`/anime/${animeId}`);
  revalidatePath("/my-anime");
  revalidatePath("/my-anime/watching");
  revalidatePath("/my-anime/finished");
  revalidatePath("/my-anime/dropped");
  revalidatePath("/");
}

// ---- reads ----

export async function fetchMyAnimeIds(): Promise<number[]> {
  const userId = await getUserIdForRead();
  if (!userId) return [];
  try {
    const rows = await asUser(userId, (db) =>
      db
        .select({ animeId: myAnimes.animeId })
        .from(myAnimes)
        .where(eq(myAnimes.userId, userId)),
    );
    return rows.map((r) => r.animeId);
  } catch (error) {
    logUnlessAborted("Failed to fetch my anime ids:", error);
    return [];
  }
}

export async function fetchMyList(
  status?: AnimeStatus,
): Promise<MyListEntry[]> {
  const userId = await getUserIdForRead();
  if (!userId) return [];

  try {
    const rows = await asUser(userId, (db) => {
      // Next upcoming episode per list entry, from the synced catalog.
      const nextEp = db
        .select({
          episode: airingEpisode.episode,
          airingAt: airingEpisode.airingAt,
        })
        .from(airingEpisode)
        .where(
          and(
            eq(airingEpisode.animeId, myAnimes.animeId),
            gt(airingEpisode.airingAt, sql`now()`),
          ),
        )
        .orderBy(airingEpisode.airingAt)
        .limit(1)
        .as("next_ep");

      return db
        .select({
          entry: myAnimes,
          anime: {
            id: anime.id,
            titleRomaji: anime.titleRomaji,
            titleEnglish: anime.titleEnglish,
            titleNative: anime.titleNative,
            coverImage: anime.coverImage,
            episodes: anime.episodes,
            season: anime.season,
            seasonYear: anime.seasonYear,
          },
          nextEpisode: nextEp.episode,
          nextAiringAt: nextEp.airingAt,
        })
        .from(myAnimes)
        .leftJoin(anime, eq(anime.id, myAnimes.animeId))
        .leftJoinLateral(nextEp, sql`true`)
        .where(
          status
            ? and(eq(myAnimes.userId, userId), eq(myAnimes.status, status))
            : eq(myAnimes.userId, userId),
        )
        .orderBy(desc(myAnimes.createdAt));
    });

    return rows.map(({ entry, anime: a, nextEpisode, nextAiringAt }) => {
      const hydrated: Anime | undefined = a
        ? {
            id: a.id,
            title: {
              userPreferred:
                a.titleRomaji ?? a.titleEnglish ?? a.titleNative ?? "",
              romaji: a.titleRomaji ?? "",
              english: a.titleEnglish ?? "",
              native: a.titleNative ?? "",
            },
            coverImage: { extraLarge: a.coverImage },
            episodes: a.episodes ?? 0,
            nextAiringEpisode:
              nextEpisode !== null && nextAiringAt
                ? {
                    episode: nextEpisode,
                    airingAt: Math.floor(nextAiringAt.getTime() / 1000),
                  }
                : null,
            season: a.season as MediaSeason,
            seasonYear: a.seasonYear ?? 0,
          }
        : undefined;

      return {
        id: entry.id,
        animeId: entry.animeId,
        status: entry.status as AnimeStatus,
        episode: entry.episode,
        createdAt: entry.createdAt.toISOString(),
        anime: hydrated,
      };
    });
  } catch (error) {
    logUnlessAborted("Failed to fetch my list:", error);
    return [];
  }
}

export async function fetchMyListStats(): Promise<MyListStats | null> {
  const userId = await getUserIdForRead();
  if (!userId) return null;
  try {
    const result = await asUser(userId, (db) =>
      db
        .select({ status: myAnimes.status, count: sql<number>`count(*)::int` })
        .from(myAnimes)
        .where(eq(myAnimes.userId, userId))
        .groupBy(myAnimes.status),
    );

    const stats: MyListStats = {
      watching: 0,
      completed: 0,
      dropped: 0,
      total: 0,
    };
    for (const row of result) {
      if (row.status === "WATCHING") stats.watching = row.count;
      else if (row.status === "COMPLETED") stats.completed = row.count;
      else if (row.status === "DROPPED") stats.dropped = row.count;
      stats.total += row.count;
    }
    return stats;
  } catch (error) {
    logUnlessAborted("Failed to fetch stats:", error);
    return null;
  }
}

export async function getMyListEntry(
  animeId: number,
): Promise<MyListEntry | null> {
  const userId = await getUserIdForRead();
  if (!userId) return null;
  try {
    const [r] = await asUser(userId, (db) =>
      db
        .select()
        .from(myAnimes)
        .where(and(eq(myAnimes.userId, userId), eq(myAnimes.animeId, animeId))),
    );
    if (!r) return null;
    return {
      id: r.id,
      animeId: r.animeId,
      status: r.status as AnimeStatus,
      episode: r.episode,
      createdAt: r.createdAt.toISOString(),
    };
  } catch {
    return null;
  }
}

export async function hasUserSavedAnime(animeId: number): Promise<boolean> {
  return (await getMyListEntry(animeId)) !== null;
}

// ---- mutations ----

export async function addToMyList(
  animeId: number,
  status: "watching" | "completed" | "dropped",
  totalEpisodes: number | null,
  refresh: boolean,
  episodeOrFormData?: number | FormData,
) {
  const userId = await getUserId();
  if (!userId) return { success: false, error: "Not authenticated" };

  const apiStatus: AnimeStatus =
    status === "completed"
      ? "COMPLETED"
      : status === "dropped"
        ? "DROPPED"
        : "WATCHING";

  let episode: number | null;
  if (status === "completed" && totalEpisodes) {
    episode = totalEpisodes;
  } else if (typeof episodeOrFormData === "number") {
    episode = episodeOrFormData;
  } else if (episodeOrFormData instanceof FormData) {
    const val = episodeOrFormData.get("episodeNumber");
    episode = val ? parseInt(val as string) : 1;
  } else {
    episode = 1;
  }

  try {
    await asUser(userId, (db) =>
      db
        .insert(myAnimes)
        .values({ userId, animeId, status: apiStatus, episode })
        .onConflictDoUpdate({
          target: [myAnimes.userId, myAnimes.animeId],
          set: { status: apiStatus, episode },
        }),
    );
    if (refresh) revalidateListPages(animeId);
    return { success: true };
  } catch (error) {
    console.error("Failed to add anime to list:", error);
    return { success: false, error: "Failed to add" };
  }
}

export async function removeFromMyList(animeId: number, refresh: boolean) {
  const userId = await getUserId();
  if (!userId) return { success: false, error: "Not authenticated" };
  try {
    await asUser(userId, (db) =>
      db
        .delete(myAnimes)
        .where(and(eq(myAnimes.userId, userId), eq(myAnimes.animeId, animeId))),
    );
    if (refresh) revalidateListPages(animeId);
    return { success: true };
  } catch (error) {
    console.error("Failed to remove anime from list:", error);
    return { success: false, error: "Failed to remove" };
  }
}

export async function removeFromMyListWithRevalidation(animeId: number) {
  return removeFromMyList(animeId, true);
}

export async function updateAnimeProgress(
  animeId: number,
  episode: number | null,
  status: AnimeStatus,
) {
  const userId = await getUserId();
  if (!userId) return { success: false, error: "Not authenticated" };
  try {
    await asUser(userId, (db) =>
      db
        .update(myAnimes)
        .set({ episode, status })
        .where(and(eq(myAnimes.userId, userId), eq(myAnimes.animeId, animeId))),
    );
    revalidateListPages();
    return { success: true };
  } catch (error) {
    console.error("Failed to update anime progress:", error);
    return { success: false, error: "Failed to update" };
  }
}
