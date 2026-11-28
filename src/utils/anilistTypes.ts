// UI-facing shapes shared by cards and the list page. The AniList response
// types used by the sync job live in src/lib/anilist/queries.ts.

export type MediaSeason = "WINTER" | "SPRING" | "SUMMER" | "FALL";

export type MediaTitle = {
  romaji: string;
  english: string;
  native: string;
};

// Only the fields cards actually render.
export type AnimeCardData = {
  id: number;
  title: MediaTitle;
  coverImage: { extraLarge: string };
  episodes?: number | null;
  nextAiringEpisode?: { airingAt: number; episode: number } | null;
  averageScore?: number | null;
  popularity?: number;
  studios?: { nodes: { name: string }[] };
};
