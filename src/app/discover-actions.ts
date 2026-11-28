"use server";

// Home & search pages only. These still call AniList live (with a Redis
// cache) and are deleted together with those pages in phase 2 of
// docs/redesign-plan.md. Nothing else should import from here.

import { cacheGet, cacheSet, TTL } from "@/lib/cache";
import {
  CalendarQueryResponse,
  SearchQueryResponse,
  AiringSchedule,
  MediaSeason,
} from "@/utils/anilistTypes";
import { getTodayRange, getWeekRangeFromToday } from "@/utils/date";

// ---- types ----

export type SearchQueryVariables = {
  page?: number;
  id?: number;
  isAdult?: boolean;
  search?: string;
  status?: string;
  season?: MediaSeason;
  seasonYear?: number;
  year?: string;
  genres?: string[];
  sort?: string[];
};

// ---- AniList GraphQL helper ----

const ANILIST_URL = "https://graphql.anilist.co";

async function anilistFetch<T>(
  query: string,
  variables?: Record<string, unknown>
): Promise<T> {
  const res = await fetch(ANILIST_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`AniList request failed: ${res.status}`);
  return res.json();
}

// ---- GraphQL queries ----

const SCHEDULE_QUERY = `
query ($weekStart: Int, $weekEnd: Int, $page: Int) {
  Page(page: $page) {
    pageInfo { hasNextPage total }
    airingSchedules(airingAt_greater: $weekStart, airingAt_lesser: $weekEnd) {
      id episode airingAt
      media {
        id idMal
        title { romaji native english }
        startDate { year month day }
        endDate { year month day }
        status season seasonYear format genres duration popularity episodes type
        averageScore description(asHtml: true) isAdult bannerImage
        nextAiringEpisode { airingAt timeUntilAiring episode }
        coverImage { extraLarge color }
        rankings { rank type season allTime }
        studios(isMain: true) { nodes { id name siteUrl } }
      }
    }
  }
}`;

const SEARCH_QUERY = `
query ($page: Int = 1, $id: Int, $isAdult: Boolean = false, $search: String, $status: MediaStatus, $season: MediaSeason, $seasonYear: Int, $year: String, $genres: [String], $sort: [MediaSort] = [POPULARITY_DESC, SCORE_DESC]) {
  Page(page: $page, perPage: 20) {
    pageInfo { total perPage currentPage lastPage hasNextPage }
    media(id: $id, type: ANIME, season: $season, format_in: [TV, ONA], status: $status, seasonYear: $seasonYear, startDate_like: $year, search: $search, genre_in: $genres, sort: $sort, isAdult: $isAdult) {
      id idMal
      title { romaji native english }
      startDate { year month day }
      endDate { year month day }
      status season seasonYear format genres duration popularity episodes type
      averageScore description(asHtml: true) isAdult bannerImage
      nextAiringEpisode { airingAt timeUntilAiring episode }
      coverImage { extraLarge color }
      rankings { rank type season allTime }
      studios(isMain: true) { nodes { id name siteUrl } }
    }
  }
}`;

const GENRE_QUERY = `query { GenreCollection }`;

// ---- schedule ----

export async function fetchSchedule(
  startOfWeek: number,
  endOfWeek: number,
  page: number
): Promise<CalendarQueryResponse> {
  const cacheKey = `schedule:${startOfWeek}:${endOfWeek}:${page}`;
  const cached = await cacheGet<CalendarQueryResponse>(cacheKey);
  if (cached) return cached;

  const data = await anilistFetch<CalendarQueryResponse>(SCHEDULE_QUERY, {
    weekStart: startOfWeek,
    weekEnd: endOfWeek,
    page,
  });

  // Deduplicate by media id
  const deduped = Array.from(
    new Map(
      data.data.Page.airingSchedules.map((s) => [s.media.id, s])
    ).values()
  );
  data.data.Page.airingSchedules = deduped;

  await cacheSet(cacheKey, data, TTL.schedule);
  return data;
}

// ---- search ----

export async function animeSearch(variables: SearchQueryVariables) {
  const keyPayload = JSON.stringify(variables);
  const encoder = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(keyPayload)
  );
  const hashHex = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16);
  const cacheKey = `search:${hashHex}`;

  let data = await cacheGet<SearchQueryResponse>(cacheKey);
  if (!data) {
    const vars: Record<string, unknown> = { ...variables };
    if (vars.year) vars.year = `${vars.year}%`;
    data = await anilistFetch<SearchQueryResponse>(SEARCH_QUERY, vars);
    await cacheSet(cacheKey, data, TTL.search);
  }

  data.data.Page.media = Array.from(
    new Map(data.data.Page.media.map((a) => [a.id, a])).values()
  );

  return data;
}

export async function fetchSearch(variables: SearchQueryVariables) {
  return animeSearch(variables);
}

// ---- genres ----

export async function fetchGenres(): Promise<string[]> {
  const cacheKey = "genres";
  const cached = await cacheGet<{ data: { GenreCollection: string[] } }>(
    cacheKey
  );
  if (cached) return cached.data.GenreCollection.filter((g) => g !== "Hentai");

  const data = await anilistFetch<{ data: { GenreCollection: string[] } }>(
    GENRE_QUERY
  );
  await cacheSet(cacheKey, data, TTL.genres);
  return data.data.GenreCollection.filter((g) => g !== "Hentai");
}

// ---- today's schedule ----

export async function fetchTodaySchedule(): Promise<AiringSchedule[]> {
  const { startOfDay, endOfDay } = getTodayRange();

  try {
    const response = await fetchSchedule(startOfDay, endOfDay, 1);
    const schedules = response.data.Page.airingSchedules;

    return schedules
      .filter(
        (s) =>
          s.media.popularity > 3000 &&
          (s.media.format === "TV" || s.media.format === "ONA") &&
          !s.media.isAdult
      )
      .sort((a, b) => a.airingAt - b.airingAt);
  } catch (error) {
    console.error("Failed to fetch today's schedule:", error);
    return [];
  }
}

// ---- watchlist airing ----

export async function fetchWatchlistAiring(
  userAnimeIds: number[]
): Promise<{ schedules: AiringSchedule[]; totalCount: number }> {
  if (!userAnimeIds.length) return { schedules: [], totalCount: 0 };

  const { startOfWeek, endOfWeek } = getWeekRangeFromToday();
  const userSet = new Set(userAnimeIds);

  try {
    const all: AiringSchedule[] = [];
    let page = 1;
    let hasNext = true;

    while (hasNext && page <= 10) {
      const response = await fetchSchedule(startOfWeek, endOfWeek, page);
      all.push(...response.data.Page.airingSchedules);
      hasNext = response.data.Page.pageInfo.hasNextPage;
      page++;
    }

    const filtered = all
      .filter((s) => userSet.has(s.media.id))
      .sort((a, b) => a.airingAt - b.airingAt);

    return { schedules: filtered, totalCount: filtered.length };
  } catch (error) {
    console.error("Failed to fetch watchlist airing:", error);
    return { schedules: [], totalCount: 0 };
  }
}

