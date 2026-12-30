import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import {
  and,
  asc,
  eq,
  gte,
  inArray,
  lte,
  gt,
  not,
  notInArray,
} from "drizzle-orm";
import { ownerDb } from "@/lib/db";
import { anime, airingEpisode, hiddenAnime, syncState } from "@/lib/schema";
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
  { minPopularity = 0, formats, includeAdult = false }: ScheduleFilters = {},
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
        includeAdult ? undefined : not(anime.isAdult),
        notInArray(
          anime.id,
          ownerDb.select({ id: hiddenAnime.animeId }).from(hiddenAnime),
        ),
      ),
    )
    .orderBy(asc(airingEpisode.airingAt));

  return rows.map((r) => ({
    episode: r.episode,
    airingAt: toUnix(r.airingAt),
    media: {
      id: r.id,
      title: {
        romaji: r.titleRomaji,
        english: r.titleEnglish,
        native: r.titleNative,
      },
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

/** The schedule page's filters. */
const SCHEDULE_FILTERS: ScheduleFilters = {
  minPopularity: 2000,
  formats: ["TV", "ONA"],
};

/** Oldest an `getUpcomingSchedule` result can be when served (its `expire`). */
const UPCOMING_MAX_AGE_MS = 3 * HOUR_MS;

/**
 * Everything the schedule page can show, for any viewer timezone: today
 * (which lies within now ± 25h anywhere, DST included) and the six days
 * after it.
 *
 * Deliberately takes no arguments. The page calls it while prerendering its
 * static shell, and on Vercel only values computed during prerendering are
 * reused by later requests ("use cache" entries computed at request time
 * live in one serverless instance's memory and are mostly misses, which sent
 * each cold instance to Neon, often while Neon was suspended). Request-time
 * code filters this result to the viewer's days instead of querying.
 *
 * The window is frozen when computed; its slack covers a result up to
 * UPCOMING_MAX_AGE_MS old.
 */
export async function getUpcomingSchedule(): Promise<ScheduleItem[]> {
  "use cache";
  cacheTag(CATALOG_TAG);
  // stale ≥ 5 minutes keeps it in the static shell.
  cacheLife({
    stale: 300,
    revalidate: HOUR_MS / 1000,
    expire: UPCOMING_MAX_AGE_MS / 1000,
  });
  const now = Date.now();
  return getSchedule(
    new Date(now - 26 * HOUR_MS),
    new Date(now + 7 * 24 * HOUR_MS + 2 * HOUR_MS + UPCOMING_MAX_AGE_MS),
    SCHEDULE_FILTERS,
  );
}

/** `items` airing in [fromSec, toSec). */
export function inRange<T extends { airingAt: number }>(
  items: T[],
  fromSec: number,
  toSec: number,
): T[] {
  return items.filter((s) => s.airingAt >= fromSec && s.airingAt < toSec);
}

/**
 * Every anime id the catalog holds. A few thousand integers at most.
 *
 * Google still crawls `/anime/<id>` URLs from the old all-of-AniList site,
 * roughly once a minute, and a query per crawl kept Neon's compute from ever
 * suspending. The proxy answers those from this list (served by
 * /api/catalog-ids), and the detail page checks it again as a fallback, so
 * unknown ids never cost a per-id query.
 *
 * "use cache: remote" so the entry is shared across serverless instances
 * instead of refetched by each cold one. The sync job's tag revalidation
 * refreshes it when ids are added, so the long cacheLife only matters if
 * syncs stop.
 */
export async function getCatalogIds(): Promise<number[]> {
  "use cache: remote";
  cacheTag(CATALOG_TAG);
  cacheLife("days");
  const rows = await ownerDb.select({ id: anime.id }).from(anime);
  return rows.map((r) => r.id);
}

export async function isCatalogAnime(id: number): Promise<boolean> {
  return (await getCatalogIds()).includes(id);
}

export async function getAnimeDetail(id: number): Promise<AnimeDetail | null> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");
  const [row] = await ownerDb.select().from(anime).where(eq(anime.id, id));
  if (!row) return null;

  const upcoming = await ownerDb
    .select({
      episode: airingEpisode.episode,
      airingAt: airingEpisode.airingAt,
    })
    .from(airingEpisode)
    .where(
      and(
        eq(airingEpisode.animeId, id),
        gt(airingEpisode.airingAt, new Date()),
      ),
    )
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
      .select({
        lastSuccessAt: syncState.lastSuccessAt,
        lastError: syncState.lastError,
      })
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
