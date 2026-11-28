import "server-only";
import { getTableColumns, lt, sql, type SQL } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { ownerDb } from "@/lib/db";
import {
  anime,
  airingEpisode,
  myAnimes,
  syncState,
  type NewAiringEpisodeRow,
  type NewAnimeRow,
} from "@/lib/schema";
import { anilistQuery } from "@/lib/anilist/client";
import {
  MEDIA_BY_IDS_QUERY,
  SCHEDULE_PAGE_QUERY,
  type AniListMedia,
  type MediaByIdsResponse,
  type SchedulePageResponse,
} from "@/lib/anilist/queries";

const DAY = 24 * 60 * 60;
const LOOKBACK_DAYS = 1;
const LOOKAHEAD_DAYS = 14;
const PRUNE_AFTER_DAYS = 30;
const MAX_SCHEDULE_PAGES = 40;
const REFRESH_LIST_ANIME_AFTER_DAYS = 7;
// AniList allows ~30 req/min while degraded (90 normally). Stay under 30.
const REQUEST_GAP_MS = 2_100;
const UPSERT_CHUNK = 200;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---- mapping ----

function fuzzyToDate(d: AniListMedia["startDate"]): string | null {
  if (!d?.year || !d.month || !d.day) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.year}-${pad(d.month)}-${pad(d.day)}`;
}

export function mapMedia(m: AniListMedia): NewAnimeRow {
  return {
    id: m.id,
    idMal: m.idMal,
    titleRomaji: m.title.romaji,
    titleEnglish: m.title.english,
    titleNative: m.title.native,
    coverImage: m.coverImage.extraLarge,
    coverColor: m.coverImage.color,
    bannerImage: m.bannerImage,
    description: m.description,
    format: m.format,
    status: m.status,
    episodes: m.episodes,
    duration: m.duration,
    genres: m.genres ?? [],
    studio: m.studios?.nodes[0]?.name ?? null,
    season: m.season,
    seasonYear: m.seasonYear,
    popularity: m.popularity ?? 0,
    averageScore: m.averageScore,
    isAdult: m.isAdult ?? false,
    startDate: fuzzyToDate(m.startDate),
    endDate: fuzzyToDate(m.endDate),
    externalLinks: (m.externalLinks ?? [])
      .filter((l) => !l.isDisabled)
      .map(({ site, url, type, color, icon }) => ({ site, url, type, color, icon })),
    trailer: m.trailer?.id && m.trailer.site ? m.trailer : null,
    syncedAt: new Date(),
  };
}

function nextEpisodeRow(m: AniListMedia): NewAiringEpisodeRow | null {
  if (!m.nextAiringEpisode) return null;
  return {
    animeId: m.id,
    episode: m.nextAiringEpisode.episode,
    airingAt: new Date(m.nextAiringEpisode.airingAt * 1000),
  };
}

// ---- upserts ----

/** `SET col = excluded.col` for every column except the primary key(s). */
function excludedSet(table: PgTable, skip: string[]): Record<string, SQL> {
  const set: Record<string, SQL> = {};
  for (const [key, col] of Object.entries(getTableColumns(table))) {
    if (skip.includes(key)) continue;
    set[key] = sql.raw(`excluded."${col.name}"`);
  }
  return set;
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

async function upsertAnime(rows: Map<number, NewAnimeRow>) {
  for (const batch of chunk([...rows.values()], UPSERT_CHUNK)) {
    await ownerDb
      .insert(anime)
      .values(batch)
      .onConflictDoUpdate({ target: anime.id, set: excludedSet(anime, ["id"]) });
  }
}

async function upsertEpisodes(rows: Map<string, NewAiringEpisodeRow>) {
  for (const batch of chunk([...rows.values()], UPSERT_CHUNK)) {
    await ownerDb
      .insert(airingEpisode)
      .values(batch)
      .onConflictDoUpdate({
        target: [airingEpisode.animeId, airingEpisode.episode],
        set: { airingAt: sql.raw(`excluded."airing_at"`) },
      });
  }
}

// ---- fetch steps ----

async function fetchScheduleWindow(from: number, to: number) {
  const animeRows = new Map<number, NewAnimeRow>();
  const episodeRows = new Map<string, NewAiringEpisodeRow>();

  for (let page = 1; page <= MAX_SCHEDULE_PAGES; page++) {
    if (page > 1) await sleep(REQUEST_GAP_MS);
    const data = await anilistQuery<SchedulePageResponse>(SCHEDULE_PAGE_QUERY, {
      from,
      to,
      page,
    });

    for (const s of data.Page.airingSchedules) {
      animeRows.set(s.media.id, mapMedia(s.media));
      episodeRows.set(`${s.media.id}:${s.episode}`, {
        animeId: s.media.id,
        episode: s.episode,
        airingAt: new Date(s.airingAt * 1000),
      });
    }

    if (!data.Page.pageInfo.hasNextPage) break;
  }

  return { animeRows, episodeRows };
}

/**
 * Anime in someone's list that the schedule window didn't cover: never synced,
 * or still airing and not refreshed for a while (e.g. on a mid-season break).
 */
async function listAnimeNeedingRefresh(alreadySynced: Set<number>) {
  const staleBefore = new Date(Date.now() - REFRESH_LIST_ANIME_AFTER_DAYS * DAY * 1000);
  const rows = await ownerDb
    .selectDistinct({ id: myAnimes.animeId })
    .from(myAnimes)
    .leftJoin(anime, sql`${anime.id} = ${myAnimes.animeId}`)
    .where(
      sql`${anime.id} is null or (${anime.status} in ('RELEASING', 'NOT_YET_RELEASED') and ${anime.syncedAt} < ${staleBefore})`
    );
  return rows.map((r) => r.id).filter((id) => !alreadySynced.has(id));
}

async function fetchMediaByIds(ids: number[]) {
  const animeRows = new Map<number, NewAnimeRow>();
  const episodeRows = new Map<string, NewAiringEpisodeRow>();

  for (const [i, batch] of chunk(ids, 50).entries()) {
    if (i > 0) await sleep(REQUEST_GAP_MS);
    const data = await anilistQuery<MediaByIdsResponse>(MEDIA_BY_IDS_QUERY, {
      ids: batch,
    });
    for (const m of data.Page.media) {
      animeRows.set(m.id, mapMedia(m));
      const ep = nextEpisodeRow(m);
      if (ep) episodeRows.set(`${ep.animeId}:${ep.episode}`, ep);
    }
  }

  return { animeRows, episodeRows };
}

// ---- entry point ----

export type SyncResult = {
  animeSynced: number;
  episodesSynced: number;
  listAnimeBackfilled: number;
  episodesPruned: number;
  durationMs: number;
};

async function recordSyncState(values: Partial<typeof syncState.$inferInsert>) {
  await ownerDb
    .insert(syncState)
    .values({ id: 1, ...values })
    .onConflictDoUpdate({ target: syncState.id, set: values });
}

/**
 * Pull the airing schedule (and any list anime it missed) from AniList into
 * Postgres. Data is upserted step by step, so a failure partway keeps
 * whatever was already written — fresher partial data beats none.
 */
export async function runSync(): Promise<SyncResult> {
  const started = Date.now();
  await recordSyncState({ lastAttemptAt: new Date() });

  try {
    const now = Math.floor(started / 1000);
    const schedule = await fetchScheduleWindow(
      now - LOOKBACK_DAYS * DAY,
      now + LOOKAHEAD_DAYS * DAY
    );
    // Anime first — airing_episode has a foreign key to it.
    await upsertAnime(schedule.animeRows);
    await upsertEpisodes(schedule.episodeRows);

    const backfillIds = await listAnimeNeedingRefresh(
      new Set(schedule.animeRows.keys())
    );
    let backfilled: Awaited<ReturnType<typeof fetchMediaByIds>> = {
      animeRows: new Map(),
      episodeRows: new Map(),
    };
    if (backfillIds.length) {
      await sleep(REQUEST_GAP_MS);
      backfilled = await fetchMediaByIds(backfillIds);
      await upsertAnime(backfilled.animeRows);
      await upsertEpisodes(backfilled.episodeRows);
    }

    const pruneBefore = new Date((now - PRUNE_AFTER_DAYS * DAY) * 1000);
    const pruned = await ownerDb
      .delete(airingEpisode)
      .where(lt(airingEpisode.airingAt, pruneBefore))
      .returning({ animeId: airingEpisode.animeId });

    const result: SyncResult = {
      animeSynced: schedule.animeRows.size + backfilled.animeRows.size,
      episodesSynced: schedule.episodeRows.size + backfilled.episodeRows.size,
      listAnimeBackfilled: backfilled.animeRows.size,
      episodesPruned: pruned.length,
      durationMs: Date.now() - started,
    };

    await recordSyncState({
      lastSuccessAt: new Date(),
      lastError: null,
      animeSynced: result.animeSynced,
      episodesSynced: result.episodesSynced,
    });
    return result;
  } catch (err) {
    await recordSyncState({
      lastError: `${new Date().toISOString()}: ${(err as Error).message}`.slice(0, 2000),
    }).catch(() => {});
    throw err;
  }
}
