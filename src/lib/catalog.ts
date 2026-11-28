import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { and, asc, eq, gte, inArray, lte, gt, not } from "drizzle-orm";
import { ownerDb } from "@/lib/db";
import { anime, airingEpisode, syncState } from "@/lib/schema";
import type {
  AnimeDetail,
  ScheduleItem,
  SyncStatus,
} from "@/lib/catalog-types";

// Catalog reads only. The catalog is public data, so these use the owner
// connection (no user JWT needed, works for signed-out visitors). Nothing
// here talks to AniList.
//
// Every read is cached under the `catalog` tag; the sync job revalidates it
// after writing, so pages see new data as soon as a sync finishes.
export const CATALOG_TAG = "catalog";

const toUnix = (d: Date) => Math.floor(d.getTime() / 1000);

export type ScheduleFilters = {
  minPopularity?: number;
  formats?: string[];
  includeAdult?: boolean;
};

export async function getSchedule(
  from: Date,
  to: Date,
  { minPopularity = 0, formats, includeAdult = false }: ScheduleFilters = {}
): Promise<ScheduleItem[]> {
  const rows = await ownerDb
    .select({
      episode: airingEpisode.episode,
      airingAt: airingEpisode.airingAt,
      id: anime.id,
      titleRomaji: anime.titleRomaji,
      titleEnglish: anime.titleEnglish,
      titleNative: anime.titleNative,
      coverImage: anime.coverImage,
      episodes: anime.episodes,
      averageScore: anime.averageScore,
      popularity: anime.popularity,
      format: anime.format,
    })
    .from(airingEpisode)
    .innerJoin(anime, eq(anime.id, airingEpisode.animeId))
    .where(
      and(
        gte(airingEpisode.airingAt, from),
        lte(airingEpisode.airingAt, to),
        gte(anime.popularity, minPopularity),
        formats?.length ? inArray(anime.format, formats) : undefined,
        includeAdult ? undefined : not(anime.isAdult)
      )
    )
    .orderBy(asc(airingEpisode.airingAt));

  return rows.map((r) => ({
    episode: r.episode,
    airingAt: toUnix(r.airingAt),
    media: {
      id: r.id,
      title: { romaji: r.titleRomaji, english: r.titleEnglish, native: r.titleNative },
      coverImage: { extraLarge: r.coverImage },
      episodes: r.episodes,
      averageScore: r.averageScore,
      popularity: r.popularity,
      format: r.format,
      nextAiringEpisode: { airingAt: toUnix(r.airingAt), episode: r.episode },
    },
  }));
}

const HOUR_MS = 60 * 60 * 1000;

/**
 * Schedule for "the viewer's local today + 6 days". The server doesn't know
 * the viewer's timezone, so this returns a window wide enough to cover it
 * anywhere (UTC-12 … UTC+14); the client buckets into local days.
 */
export async function getWeekSchedule(filters?: ScheduleFilters) {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");
  // Frozen with the cache entry (≤1h old). The window has a day of slack on
  // both sides, so that doesn't drop anything from the visible week.
  const now = Date.now();
  return getSchedule(
    new Date(now - 36 * HOUR_MS),
    new Date(now + 8 * 24 * HOUR_MS),
    filters
  );
}

export async function getAnimeDetail(id: number): Promise<AnimeDetail | null> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");
  const [row] = await ownerDb.select().from(anime).where(eq(anime.id, id));
  if (!row) return null;

  const upcoming = await ownerDb
    .select({ episode: airingEpisode.episode, airingAt: airingEpisode.airingAt })
    .from(airingEpisode)
    .where(and(eq(airingEpisode.animeId, id), gt(airingEpisode.airingAt, new Date())))
    .orderBy(asc(airingEpisode.airingAt))
    .limit(5);

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { syncedAt, ...rest } = row;
  const upcomingEpisodes = upcoming.map((e) => ({
    episode: e.episode,
    airingAt: toUnix(e.airingAt),
  }));
  return {
    ...rest,
    upcomingEpisodes,
    nextAiringEpisode: upcomingEpisodes[0] ?? null,
  };
}

export async function getSyncStatus(): Promise<SyncStatus> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");
  try {
    const [row] = await ownerDb
      .select({ lastSuccessAt: syncState.lastSuccessAt, lastError: syncState.lastError })
      .from(syncState)
      .where(eq(syncState.id, 1));
    return {
      lastSuccessAt: row?.lastSuccessAt?.toISOString() ?? null,
      lastError: row?.lastError ?? null,
    };
  } catch {
    return { lastSuccessAt: null, lastError: null };
  }
}
