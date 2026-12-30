import { sql } from "drizzle-orm";
import {
  pgTable,
  pgPolicy,
  serial,
  text,
  integer,
  boolean,
  date,
  jsonb,
  timestamp,
  unique,
  primaryKey,
  index,
  type PgPolicy,
} from "drizzle-orm/pg-core";
import {
  anonymousRole,
  authenticatedRole,
  authUid,
  crudPolicy,
} from "drizzle-orm/neon";

// RLS model
// ─────────
// - `my_animes` is user data: queries run via asUser() (src/lib/db.ts) as the
//   `authenticated` role with the Clerk-verified user id as `auth.user_id()`,
//   and can only see and change that user's rows.
// - `anime` / `airing_episode` are a public catalog: readable by
//   `authenticated` and `anonymous`, writable only by the owner role (the
//   sync job). No write policies means no writes for non-owner roles.
// - `sync_state` and `hidden_anime` are internal: RLS on, no policies → owner
//   only.
//
// Table-level GRANTs aren't managed by Drizzle; see scripts/rls-setup.sql.

export const myAnimes = pgTable(
  "my_animes",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull(),
    animeId: integer("anime_id").notNull(),
    status: text("status").notNull().default("WATCHING"), // WATCHING | COMPLETED | DROPPED
    episode: integer("episode"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    unique().on(t.userId, t.animeId),
    ...crudPolicy({
      role: authenticatedRole,
      read: authUid(t.userId),
      modify: authUid(t.userId),
    }).filter((p): p is PgPolicy => p !== undefined),
  ],
);

export type ExternalLink = {
  site: string;
  url: string;
  type: string | null; // STREAMING | INFO | SOCIAL
  color: string | null;
  icon: string | null;
};

export type Trailer = { id: string; site: string };

export const anime = pgTable(
  "anime",
  {
    id: integer("id").primaryKey(), // AniList media id
    idMal: integer("id_mal"),
    titleRomaji: text("title_romaji"),
    titleEnglish: text("title_english"),
    titleNative: text("title_native"),
    coverImage: text("cover_image").notNull(),
    coverColor: text("cover_color"),
    bannerImage: text("banner_image"),
    description: text("description"), // HTML from AniList
    format: text("format"),
    status: text("status"),
    episodes: integer("episodes"),
    duration: integer("duration"),
    genres: text("genres")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    studio: text("studio"),
    season: text("season"),
    seasonYear: integer("season_year"),
    popularity: integer("popularity").notNull().default(0),
    averageScore: integer("average_score"),
    isAdult: boolean("is_adult").notNull().default(false),
    startDate: date("start_date"),
    endDate: date("end_date"),
    externalLinks: jsonb("external_links")
      .$type<ExternalLink[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    trailer: jsonb("trailer").$type<Trailer | null>(),
    syncedAt: timestamp("synced_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  () => [
    pgPolicy("anime_public_read", {
      for: "select",
      to: [authenticatedRole, anonymousRole],
      using: sql`true`,
    }),
  ],
);

export const airingEpisode = pgTable(
  "airing_episode",
  {
    animeId: integer("anime_id")
      .notNull()
      .references(() => anime.id, { onDelete: "cascade" }),
    episode: integer("episode").notNull(),
    airingAt: timestamp("airing_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.animeId, t.episode] }),
    index("airing_episode_airing_at_idx").on(t.airingAt),
    pgPolicy("airing_episode_public_read", {
      for: "select",
      to: [authenticatedRole, anonymousRole],
      using: sql`true`,
    }),
  ],
);

/**
 * Anime kept off the schedule by hand (`npm run anime:hide`). A separate
 * table because the sync job overwrites every column of `anime`.
 */
export const hiddenAnime = pgTable("hidden_anime", {
  animeId: integer("anime_id")
    .primaryKey()
    .references(() => anime.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
}).enableRLS();

export const syncState = pgTable("sync_state", {
  id: integer("id").primaryKey().default(1),
  lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
  lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
  lastError: text("last_error"),
  episodesSynced: integer("episodes_synced"),
  animeSynced: integer("anime_synced"),
}).enableRLS();

export type AnimeRow = typeof anime.$inferSelect;
export type NewAnimeRow = typeof anime.$inferInsert;
export type NewAiringEpisodeRow = typeof airingEpisode.$inferInsert;
