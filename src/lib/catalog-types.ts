// Shapes the catalog read layer hands to components. No server-only imports
// here — client components import these types.

import type { AnimeRow } from "@/lib/schema";

export type AnimeTitle = {
  romaji: string | null;
  english: string | null;
  native: string | null;
};

export type ScheduleMedia = {
  id: number;
  title: AnimeTitle;
  coverImage: { extraLarge: string };
  episodes: number | null;
  averageScore: number | null;
  popularity: number;
  format: string | null;
  /** The episode this schedule slot is for (not necessarily the global next). */
  nextAiringEpisode: { airingAt: number; episode: number };
};

export type ScheduleItem = {
  episode: number;
  /** Unix seconds */
  airingAt: number;
  media: ScheduleMedia;
};

export type UpcomingEpisode = { episode: number; airingAt: number };

export type AnimeDetail = Omit<AnimeRow, "syncedAt"> & {
  nextAiringEpisode: UpcomingEpisode | null;
  upcomingEpisodes: UpcomingEpisode[];
};

export type SyncStatus = {
  lastSuccessAt: string | null;
  lastError: string | null;
};

export function displayTitle(t: AnimeTitle): string {
  return t.english ?? t.romaji ?? t.native ?? "Untitled";
}
