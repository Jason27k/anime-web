import "server-only";

// Everything the catalog stores about a show. Keep in sync with AniListMedia
// and mapMedia() below.
const MEDIA_FIELDS = `
  id idMal
  title { romaji english native }
  coverImage { extraLarge color }
  bannerImage
  description(asHtml: true)
  format status(version: 2) episodes duration genres
  season seasonYear popularity averageScore isAdult
  startDate { year month day }
  endDate { year month day }
  studios(isMain: true) { nodes { name } }
  externalLinks { site url type color icon isDisabled }
  trailer { id site }
  nextAiringEpisode { airingAt episode }
`;

export const SCHEDULE_PAGE_QUERY = `
query ($from: Int, $to: Int, $page: Int) {
  Page(page: $page, perPage: 50) {
    pageInfo { hasNextPage }
    airingSchedules(airingAt_greater: $from, airingAt_lesser: $to, sort: TIME) {
      episode airingAt
      media { ${MEDIA_FIELDS} }
    }
  }
}`;

export const MEDIA_BY_IDS_QUERY = `
query ($ids: [Int]) {
  Page(page: 1, perPage: 50) {
    media(id_in: $ids, type: ANIME) { ${MEDIA_FIELDS} }
  }
}`;

type FuzzyDate = {
  year: number | null;
  month: number | null;
  day: number | null;
};

export type AniListMedia = {
  id: number;
  idMal: number | null;
  title: {
    romaji: string | null;
    english: string | null;
    native: string | null;
  };
  coverImage: { extraLarge: string; color: string | null };
  bannerImage: string | null;
  description: string | null;
  format: string | null;
  status: string | null;
  episodes: number | null;
  duration: number | null;
  genres: string[] | null;
  season: string | null;
  seasonYear: number | null;
  popularity: number | null;
  averageScore: number | null;
  isAdult: boolean | null;
  startDate: FuzzyDate | null;
  endDate: FuzzyDate | null;
  studios: { nodes: { name: string }[] } | null;
  externalLinks:
    | {
        site: string;
        url: string;
        type: string | null;
        color: string | null;
        icon: string | null;
        isDisabled: boolean | null;
      }[]
    | null;
  trailer: { id: string; site: string } | null;
  nextAiringEpisode: { airingAt: number; episode: number } | null;
};

export type SchedulePageResponse = {
  Page: {
    pageInfo: { hasNextPage: boolean };
    airingSchedules: {
      episode: number;
      airingAt: number;
      media: AniListMedia;
    }[];
  };
};

export type MediaByIdsResponse = { Page: { media: AniListMedia[] } };
