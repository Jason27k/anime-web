// @vitest-environment node
import { describe, it, vi, expect } from "vitest";
import { mapMedia } from "./sync";
import type { AniListMedia } from "./anilist/queries";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  ownerDb: {},
}));

const media: AniListMedia = {
  id: 21,
  idMal: 21,
  title: { romaji: "ONE PIECE", english: "ONE PIECE", native: "ONE PIECE" },
  coverImage: {
    extraLarge: "",
    color: null,
  },
  bannerImage: null,
  description: "A pirate story.",
  format: null,
  status: null,
  episodes: null,
  duration: null,
  genres: null,
  season: null,
  seasonYear: null,
  popularity: 781153,
  averageScore: null,
  isAdult: null,
  startDate: { year: 1999, month: 10, day: 20 },
  endDate: null,
  studios: null,
  externalLinks: [
    {
      url: "http://www.crunchyroll.com/one-piece",
      site: "Crunchyroll",
      isDisabled: false,
      type: "STREAMING",
      color: "#F88B24",
      icon: "https://s4.anilist.co/file/anilistcdn/link/icon/5-AWN2pVlluCOO.png",
    },
    {
      url: "http://www.hulu.com/one-piece",
      site: "Hulu",
      isDisabled: true,
      type: "STREAMING",
      color: "#1CE783",
      icon: "https://s4.anilist.co/file/anilistcdn/link/icon/7-rM06PQyWONGC.png",
    },
  ],
  trailer: null,
  nextAiringEpisode: null,
};

describe("mapmedia", () => {
  it("stores popularity as 0 when AniList has none", () => {
    const row = mapMedia({ ...media, popularity: null });
    expect(row.popularity).toBe(0);
  });

  it("stores start date as null when Anilist has a missing field", () => {
    const row = mapMedia({
      ...media,
      startDate: { year: 1999, month: 10, day: null },
    });
    expect(row.startDate).toBe(null);
  });

  it("stores start date as a string date when Anilist has complete fields", () => {
    const row = mapMedia(media);
    expect(row.startDate).toBe("1999-10-20");
  });

  it("removes links when Anilist has a links marked as disabled ", () => {
    const row = mapMedia(media);
    expect(row.externalLinks).toHaveLength(1);
    expect(row.externalLinks?.[0].site).toBe("Crunchyroll");
  });
});
