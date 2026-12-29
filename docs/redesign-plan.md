# Anime Trove — Schedule-First Redesign Plan

_Drafted 2026-11-28. Hosting: Vercel Hobby. Database: Neon Postgres (Drizzle). Auth: Clerk 7._

## Status

| Phase                            | State                                                                                                                                   |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 1 — Own the data                 | **Deployed to production on 2026-11-28** (PR #4). The first sync was run manually, and the calendar loads from Postgres.                |
| 2 — Cut scope + Vercel Schedules | **Deployed to production on 2026-11-28** (PR #5). The `sync-schedule` Vercel Schedule is running, and the Upstash env vars are deleted. |
| 3 — Schedule redesign            | Next, on `feat/phase-3-schedule-redesign`. See "Before starting phase 3" below.                                                         |
| 4–5                              | Not started                                                                                                                             |

### Rolling out phase 1

1. Vercel → Settings → Environment Variables: add `CRON_SECRET` (any long random string).
2. Neon `main` branch: confirm the `authenticated` role and `pg_session_jwt` extension exist (they do on `dev`, which was branched from `main`). No Neon auth provider is needed (see the RLS decision below).
3. With `DATABASE_URL` pointed at `main`:
   `node --env-file=.env.local scripts/apply-sql.mjs drizzle/0001_catalog_and_rls.sql && npm run db:grants`
4. Deploy, then seed right away instead of waiting for 09:00 UTC: `npm run db:sync -- https://<your-domain>`
5. Check `/calendar`, `/my-anime` (signed in), and an `/anime/<id>` page.

### Decisions made in phase 1

- **RLS option B** (proper), enforced in Postgres. `asUser(userId, db => query)` in `src/lib/db.ts` runs each list query in one transaction: `set_config('request.jwt.claims', {sub})`, `SET LOCAL ROLE authenticated`, then the query. `userId` comes from Clerk's server-side `auth()`. Policies live in `src/lib/schema.ts`; GRANTs in `scripts/rls-setup.sql`.
  - We first tried passing the Clerk JWT to Neon (driver `authToken`). Neon returned `jwk not found` even with the Clerk JWKS added under Data API settings, and the token's `kid` did match. Neon has folded its JWT-RLS feature into the Data API, so providers added there don't seem to apply to driver connections. Dropped on 2026-11-28; no Neon auth provider config is needed now.
- **Migrations:** `drizzle-kit generate` produces the SQL (kept in git), and `scripts/apply-sql.mjs` applies it in one transaction. The database has no `__drizzle_migrations` table (it was created with `push`), so `drizzle-kit migrate` isn't used.
- **Kept `external_links` and `trailer`** on `anime` (cheap jsonb columns). Where to watch is useful for a schedule app.
- **Redis is no longer used by list or catalog code.** Only `src/app/discover-actions.ts` (home and search, deleted in phase 2) still uses it.
- **Detail pages for anime that aren't in the catalog return 404.** During phase 1, links from home and search to shows outside the schedule window hit this until phase 2 removes those pages.

### Decisions made in phase 2

- **Cache Components is on** (`cacheComponents: true` and `partialPrefetching: true` in `next.config.ts`). It's required for `"use cache"`. The build passed with no other changes, because every page that reads request data already sits under a `loading.tsx` or `<Suspense>`.
- **Catalog caching:** `getWeekSchedule`, `getAnimeDetail` and `getSyncStatus` in `src/lib/catalog.ts` use `"use cache"` + `cacheTag("catalog")` + `cacheLife("hours")`. `runSync()` calls `revalidateTag("catalog", { expire: 0 })` when it finishes, including after a failed run, since earlier steps may already have written data. `getWeekSchedule` computes its time window inside the cache entry; the window has a day of slack on each side, so an entry up to an hour old still covers the visible week.
- **Redis removed** (`src/lib/cache.ts`, `@upstash/redis`). `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` can be deleted from Vercel.
- **`@tanstack/react-query` removed** (open decision closed). Also removed: `cmdk`, `react-intersection-observer`, and the popover, select, scroll-area, tabs, switch and separator Radix packages and their `ui/*` files. `@radix-ui/react-collapsible` and `react-slider` stay (detail page and `AnimeSheet`).
- **Header:** "Schedule" (`/`) and, when signed in, "My List". The empty list state links to the schedule instead of search. Genre chips on the detail page are plain text now.
- **Pre-existing lint errors fixed** so `npm run lint` passes: `Provider` and `AnimeSheet`'s `useMediaQuery` now use `useSyncExternalStore` instead of calling setState in an effect.
- **Not done in phase 2:** replacing `myAnimeTypes.Anime` with the Drizzle row type is left for phase 3, when `/my-anime` is reworked. `src/utils/anilistTypes.ts` was trimmed to the three UI types still in use.
- **Auth checks in pages use `auth()`, not `currentUser()`.** `currentUser()` calls Clerk's Backend API on every render; `auth()` reads the session token locally. Use `currentUser()` only when a page needs profile fields (name, avatar), and expect it to fail in aborted dev renders (see the next point).
- **`next dev` restarts renders on a `"use cache"` miss.** It abandons the first render, waits for the cache to fill, then renders again, aborting the first render's network calls with `AbortError: This operation was aborted`. That's expected in dev only. The list reads in `src/app/actions.ts` skip logging aborts (`logUnlessAborted`); new read helpers with a `try/catch` should do the same.
- **`next build` now needs a working database.** Cache Components prerenders `/` at build time, which runs the schedule query. Every Vercel environment that builds (Production and Preview) needs a valid `DATABASE_URL`, or the build fails. Before this change, a bad URL built fine and only failed when a page loaded.
- **Duplicate Vercel projects deleted.** The repo had been imported into Vercel three times in 2024 (`anime-web`, `anime-web-ecll`, `anime-web-h4u9`). The two extras held a stale `DATABASE_URL`, which caused the Preview "password authentication failed" errors. They were deleted on 2026-11-28; `anime-web` is the only project. This resolves phase 2 step 6, and previews use the `anime-web` Preview `DATABASE_URL`. A separate Neon branch for previews hasn't been set up; previews currently share whatever that variable points at.
- **Changing `next.config.ts` restarts `next dev`.** Switching git branches while the dev server runs can make it load the wrong config (it did once with a branch whose config lacked `cacheComponents`, giving _"To use "use cache", please enable the feature flag"_). Fix: `touch next.config.ts`, or restart `npm run dev`.
- **Fixed 2026-12-07:** `/anime/<unknown id>` used to render the not-found page with HTTP 200 (a soft 404). Google kept recrawling old all-of-AniList detail URLs about once a minute, and each crawl queried Neon, so the compute never suspended (about 24 active hours a day, on pace for roughly 180 of the free tier's 100 CU-hours a month). Now `src/proxy.ts` answers unknown ids with a plain 404 before Next renders anything. It checks them against the catalog's id list from the prerendered `/api/catalog-ids`, kept in memory for 10 minutes, so these requests cost no database query and no ISR write. Rendering the 404 in the page instead would have cached one page per id, about 27 KB or roughly 4–6 of Vercel Hobby's 200K monthly ISR write units each, which is too many at this crawl rate. As a fallback, the page also checks `isCatalogAnime()` before any Suspense boundary: `loading.tsx` was renamed so it no longer wraps the page, and `generateStaticParams` was added so `params` can be read outside Suspense.

## Goals

1. **Narrow the scope** to the weekly airing schedule, plus the user's own list.
2. **Keep the site working when AniList is down.** No page view should call AniList directly.
3. Leave room for an **Upcoming season** view and the **mobile app** later, without building them now.

## Non-goals (for now)

- Search, discovery, the home page carousels and genre browsing
- Characters, staff, reviews, recommendations, rankings and stats on the detail page
- Finishing or publishing the mobile app

---

## 1. Current state

### What depends on AniList

| Surface        | Call                                   | When AniList is down                                                                                                                |
| -------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `/calendar`    | `fetchSchedule` (`src/app/actions.ts`) | Error page once the Redis entry expires (6h). The cache key includes "today 00:00", so a new day always starts with an empty cache. |
| `/my-anime/*`  | `fetchMyAnimeList` (no cache)          | The `catch` returns `[]`, so the list **looks empty**.                                                                              |
| `/anime/[id]`  | `fetchAniListAnime` (very large query) | Error page once the cache entry expires.                                                                                            |
| `/`, `/search` | search, genres, today's schedule       | Being removed.                                                                                                                      |
| Images         | `s4.anilist.co` CDN                    | Usually fine, because the Next image optimizer caches them.                                                                         |

### Other issues to fix along the way

- **Timezone bug.** `getWeekRangeFromToday()` runs on the server (UTC on Vercel), but `AnimeCalendar` groups shows by day in the browser's timezone. Users west of UTC lose shows at the end of the week.
- **Row-level security isn't actually enforced.** `getDb(token)` ignores the token and uses the `DATABASE_URL` owner connection, which bypasses RLS. Security currently depends entirely on the `WHERE user_id = …` clauses in the app. That's fine for now, but either remove the RLS pretense or wire it up properly (see §8).

---

## 2. Target architecture

```
                ┌───── every 6h (Vercel Schedules, Hobby; daily legacy cron until phase 2) ─────┐
                 ▼                                                                 │
 /api/cron/sync-schedule ──▶ AniList GraphQL ──▶ upsert into Neon tables           │
                                                   anime / airing_episode /        │
                                                   sync_state                      │
                                                          ▲                        │
 Pages (/, /my-anime, /anime/[id]) ───── SQL only ────────┘                        │
 /api/my-list/* (mobile) ──────────────── SQL only ───────┘                        │
                                                                                   │
                                                                                   │
 Manual runs: dashboard "Run Schedule" / `vercel schedules invoke` / db:sync ─────┘
```

**Rule:** only the sync job talks to AniList. If a sync fails, the site keeps serving the last good data and shows an "Updated X ago" indicator.

---

## 3. Database schema (Drizzle, `src/lib/schema.ts`)

```ts
anime
  id            integer  PK          -- AniList media id
  id_mal        integer  null
  title_romaji  text
  title_english text     null
  title_native  text     null
  cover_image   text                 -- extraLarge
  cover_color   text     null
  banner_image  text     null
  description   text     null        -- HTML from AniList
  format        text                 -- TV | ONA | ...
  status        text                 -- RELEASING | FINISHED | NOT_YET_RELEASED ...
  episodes      integer  null
  duration      integer  null
  genres        text[]
  studio        text     null        -- main studio name
  season        text     null
  season_year   integer  null
  popularity    integer
  average_score integer  null
  is_adult      boolean
  start_date    date     null
  end_date      date     null
  synced_at     timestamptz

airing_episode
  anime_id      integer  FK -> anime.id
  episode       integer
  airing_at     timestamptz
  PK (anime_id, episode)
  INDEX (airing_at)

sync_state (single row, id = 1)
  last_success_at timestamptz null
  last_attempt_at timestamptz null
  last_error      text        null
  episodes_synced integer     null
```

- `my_animes.anime_id` stays a plain integer. A foreign key isn't required, because older list entries may need backfilling first (see the sync step that backfills list anime).
- Generate the migration with `npm run db:generate`, and apply it to a **Neon branch** first (see §7).

---

## 4. Sync job

**Route:** `src/app/api/cron/sync-schedule/route.ts` (`GET`, which is what Vercel Cron sends).

**Auth:** require `Authorization: Bearer ${CRON_SECRET}`. Vercel sends this automatically when the `CRON_SECRET` env var is set.

**Steps:**

1. Record `last_attempt_at`.
2. **Schedule window:** from `now − 1 day` to `now + 14 days`. Page through `airingSchedules` (`perPage: 50`) with a small delay between pages to stay under AniList's rate limit (~30 requests/min while degraded, normally 90). Expect about 10–20 pages.
3. Upsert every `media` into `anime`, and every schedule entry into `airing_episode`. Use batched `INSERT … ON CONFLICT DO UPDATE`.
4. **Backfill list anime:** find `my_animes.anime_id` values with no `anime` row, **or** whose `anime.status = 'RELEASING'` and `synced_at` is older than 7 days. Fetch them via `Page(media(id_in: …))` in batches of 50 and upsert. This keeps finished or older shows in users' lists hydrated.
5. **Prune** `airing_episode` rows older than about 30 days. Never delete `anime` rows.
6. Record `last_success_at` and `episodes_synced`, and clear `last_error`.
7. **On any error:** write `last_error` and return 500. **Don't roll back** data that was already upserted, because partial fresh data beats none.

**Retries:** wrap the AniList fetch in 3 attempts with exponential backoff (2s, 8s, 20s). Respect `Retry-After` on 429 responses.

**Timeout:** `export const maxDuration = 60`. Vercel rejected 300 on this Hobby project, so 60 is the maximum here. A normal run takes 13 to 20 seconds. The sync stops calling AniList after 45 seconds, saves what it has fetched, and records the run as partial in `sync_state.last_error`.

**Manual trigger:** the same endpoint can be called with `curl -H "Authorization: Bearer $CRON_SECRET"` for local or dev seeding.

### Scheduling on Vercel Hobby

**Phase 1 (replaced in phase 2):** a legacy Vercel cron job in `vercel.json`:

```json
{ "crons": [{ "path": "/api/cron/sync-schedule", "schedule": "0 9 * * *" }] }
```

Legacy cron jobs on Hobby run **once a day**, at any point within the scheduled hour. Vercel now labels them "Legacy": _"Cron Jobs are a legacy feature and will be migrated to Schedules in the future"_ (no date given).

**Phase 2: migrate to Vercel Schedules.** Source: [Migrate from Cron Jobs](https://vercel.com/docs/schedules/migrate-from-cron-jobs), plus the Schedules [overview](https://vercel.com/docs/schedules), [concepts](https://vercel.com/docs/schedules/concepts) and [limits](https://vercel.com/docs/schedules/limits) pages, read on 2026-11-28.

- **It's a `vercel.json`-only change.** Replace `crons` with a `schedules` object keyed by name. Remove `crons` in the **same** commit; Vercel's docs say that if you keep both, the route runs twice for each occurrence.

  ```json
  {
    "$schema": "https://openapi.vercel.sh/vercel.json",
    "schedules": {
      "sync-schedule": {
        "schedule": "0 */6 * * *",
        "path": "/api/cron/sync-schedule",
        "requestMethod": "GET"
      }
    }
  }
  ```

- **No route changes.** Schedules default to `POST`, so `"requestMethod": "GET"` keeps the existing handler. Requests still carry `Authorization: Bearer <CRON_SECRET>`, `user-agent: vercel-cron/1.0` and `x-vercel-cron-schedule`, so the `CRON_SECRET` check keeps working. No package is needed for path targets.
- **Hobby limits.** At most one run every **15 minutes**, with a fixed 15-minute jitter window (a run starts somewhere inside it). Up to 100 static schedules per deployment, and 5,000 runs per billing period counting manual runs. Every 6h is about 120 runs a month; even hourly (about 740) would fit.
- **Better than daily.** Airing delays and newly announced episodes appear within hours instead of up to a day later. This removes the need for a GitHub Actions or Cloudflare trigger (§9). Each run makes about 8 to 12 AniList requests, well under its rate limit.
- **No retries for path targets.** Vercel doesn't retry if the route errors or times out. That's fine here: the next run is 6h later, and the 14-day window covers gaps. Late runs are still delivered until the jitter window plus the run interval has passed.
- **History and manual runs.** Each schedule has an execution history (dashboard and `vercel schedules` CLI). Run one manually with **Run Schedule** or `vercel schedules invoke sync-schedule`. Pause one with `vercel schedules disable sync-schedule`, with no redeploy needed.
- **Preview.** Schedules exist per environment, and a new static schedule on a Preview branch starts **Inactive**. Leave preview schedules off until the Preview `DATABASE_URL` is fixed and the preview database has the migration.
- **Rollout:** deploy to production. Schedules are created when the deployment becomes production, and the old cron job stops. Then confirm `sync-schedule` is listed under Schedules, click **Run Schedule** once, and check the execution history and `sync_state`.
- **Not checked yet** (on the [handle-runs](https://vercel.com/docs/schedules/handle-runs) page): the names of the extra execution-ID and scheduled-time headers, and which `CRON_SECRET` is sent on Preview or rollbacks. Neither is needed for the migration.

---

## 5. Read path changes (`src/app/actions.ts` → split into modules)

Split the 650-line `actions.ts` into:

- `src/lib/anilist/` — the GraphQL client, queries and response mapping. Imported **only** by the sync job.
- `src/lib/catalog.ts` — catalog reads: `getSchedule(from, to)`, `getAnime(id)`, `getUpcomingEpisodes(id)`, `getSyncState()`.
- `src/app/actions.ts` — list mutations and server actions only (`addToMyList`, `removeFromMyList`, `updateAnimeProgress`, `getMyListEntry`).
- `src/lib/my-list.ts` — `fetchMyList(status)` as **one join** of `my_animes ⋈ anime`, plus the next `airing_episode` from a lateral subquery. No external calls.

**Caching:** catalog reads become cheap indexed queries. Use the Next 16 `"use cache"` directive with `cacheTag('catalog')` and `cacheLife('hours')` on catalog reads, and have the sync job call `revalidateTag('catalog')` at the end. (Read `node_modules/next/dist/docs/01-app/03-api-reference/01-directives/use-cache.md` and `04-functions/cacheTag.md` first, because the API differs from older Next versions.) **Upstash Redis can then be removed** (`src/lib/cache.ts`, `@upstash/redis`). The user-list cache entries go away too, since list queries are a single join.

**Timezone fix:** the schedule page fetches `now − 1 day` to `now + 8 days` on the server, and the **client** groups shows into its own local "today plus 6 days". Delete `getWeekRangeFromToday` and `getTodayRange` from the server code.

---

## 6. App scope after the redesign

### Routes

| Route                                                | Status                  | Notes                                                 |
| ---------------------------------------------------- | ----------------------- | ----------------------------------------------------- |
| `/`                                                  | **New home = Schedule** | Moved from `/calendar`                                |
| `/calendar`                                          | Redirect → `/`          | `redirects()` in `next.config.ts` (permanent)         |
| `/search`                                            | Redirect → `/`          | Then delete the route                                 |
| `/my-anime`, `/watching`, `/finished`, `/dropped`    | Keep                    | Read from the local database                          |
| `/anime/[id]`                                        | **Keep, slimmed**       | Local data only                                       |
| `/sign-in`, `/sign-up`, `/forgot-password`, `/oauth` | Keep                    | Unchanged                                             |
| `/api/my-list/*`                                     | Keep                    | Cheap to keep, and the mobile app may come back (§10) |
| `/api/cron/sync-schedule`                            | New                     |                                                       |

### Schedule page (`/`)

- **Header:** the week range and "All times in your timezone (America/…)". Add a small "Updated 3h ago" indicator from `sync_state`. If `last_success_at` is older than 48h, show a stale warning.
- **Airing today:** shows ordered by time, with a live countdown (`formatTimeUntilAiring`) and an "aired" state for past episodes. For logged-in users, highlight shows from their list.
- **Rest of the week:** the existing collapsible day sections.
- **Filters** (client-side, saved in `localStorage`): _My list only_, _Format_ (TV / ONA / all), _Hide low popularity_ (replaces the hard-coded `MIN_MEMBERS = 2000`).
- **Add to list** directly from each card through the existing `AnimeSheet`. Now that search is gone, this is the **main way to add shows**. The trade-off is accepted: users can only add shows while they're airing.

### My anime (`/my-anime`)

- The same tabs and stats, backed by the join.
- Each watching entry shows the **next episode's air time** and "**N episodes behind**" (latest aired episode minus `my_animes.episode`).

### Slim detail page (`/anime/[id]`)

- Data comes from `getAnime(id)` plus `getUpcomingEpisodes(id)`.
- Shows: banner, cover, titles, description, genres, studio, format/episodes/status, season, average score, the next few air dates, and the list status with add/update/remove.
- If the anime isn't in the local database, show `notFound()`. Don't call AniList from the page.
- Drop: characters, staff, reviews, recommendations, rankings, stats, external/streaming links, trailer. (External links could come back later as an extra column if wanted.)

### Delete

- **Routes:** `src/app/(home)/`, `src/app/search/`
- **Components:** `HeroCarousel`, `AnimeHomeRows`, `AnimeRow`, `SearchFields`, `GenreComboBox`, and probably `AnimeDisplay`, `AnimeList`, `AnimeCardOverlay`. Grep for remaining imports before deleting.
- **Actions/queries:** `animeSearch`, `fetchSearch`, `fetchGenres`, `fetchTodaySchedule`, `fetchWatchlistAiring`, `SEARCH_QUERY`, `GENRE_QUERY`, `ANIME_BY_ID_QUERY`
- **Types:** trim `src/utils/anilistTypes.ts` down to what the sync mapper needs. Replace `myAnimeTypes.Anime` with the Drizzle-inferred `anime` row type.
- **Dependencies:** after deleting search, re-check whether these are still used: `cmdk`, `@radix-ui/react-slider`, `@radix-ui/react-popover`, `@radix-ui/react-select`, `@radix-ui/react-scroll-area`, `@radix-ui/react-tabs`, `react-intersection-observer`, `@tanstack/react-query` (and the `Provider`), and `@upstash/redis`. Remove the matching `src/components/ui/*` files.

---

## 7. Neon plugin / MCP

**Useful but optional.** Drizzle-kit already handles migrations. Where it helps:

- **Branching:** create a `redesign` branch, point local `DATABASE_URL` at it, and run migrations and a first sync without touching production data. Merge by running the same migration on `main`.
- **Inspection:** quickly check row counts and query plans (for example, that the `airing_at` index is used) without writing scripts.

If you add it, use it for branch and inspection work. Keep schema changes going through `drizzle-kit generate` so migrations stay in git.

---

## 8. Security and env

- **New env vars:** `CRON_SECRET` (Vercel, all environments).
- **Removed env vars:** `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (after phase 1 is done).
- **Row-level security (decide during phase 1):**
  - **Option A (simple):** acknowledge that the app uses the owner role. Delete `scripts/rls-setup.sql` and the unused token parameter in `getDb`, and rely on the app's `WHERE` clauses (this is today's actual behavior).
  - **Option B (proper):** use Neon RLS with Clerk JWTs for `my_animes`, plus a public `SELECT` policy on `anime` and `airing_episode`. The cron writes with the owner connection.
  - **Recommendation:** A now, B when the mobile app returns, because that's when a second client touches the database.
- The proxy (`src/proxy.ts`) already runs Clerk on `/api/*`. The cron route must be reachable without a Clerk session: it's protected by `CRON_SECRET`, not by Clerk.

---

## 9. Hosting: should we move to Cloudflare?

**Recommendation: stay on Vercel.** Vercel Schedules (phase 2, §4) give sync runs every 15 minutes at the most on Hobby. That covers the one thing Cloudflare offered here.

|                  | Vercel Hobby (stay)                                                                      | Full move to Cloudflare (OpenNext)                                                                                                                                             |
| ---------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Sync frequency   | Legacy cron: 1/day. **Schedules: as often as every 15 min**, with a 15-min jitter window | Any cron expression, free tier                                                                                                                                                 |
| Next 16 support  | Native, same day                                                                         | Through the `@opennextjs/cloudflare` adapter, which can lag new Next releases. Some features (image optimization, certain caching behaviors) need extra setup or paid add-ons. |
| Migration effort | None                                                                                     | Adapter config, Wrangler, env and secrets setup, image loader, re-verifying Clerk and Neon on the Workers runtime                                                              |
| Analytics        | `@vercel/analytics`, `speed-insights`                                                    | Replace with Cloudflare Web Analytics                                                                                                                                          |

Once the database holds a 14-day window, the site doesn't need frequent syncs to stay up. More frequent syncs only make delays and new shows appear sooner. The plan uses a 6-hourly Vercel Schedule for that. GitHub Actions or a Cloudflare Worker cron trigger is only a fallback if Vercel Schedules turn out unreliable.

A full move to Cloudflare is worth revisiting only if Vercel Hobby limits start hurting elsewhere (function duration, bandwidth, commercial use terms).

---

## 10. Mobile app (deferred)

- **Keep** `/api/my-list`, `/api/my-list/[animeId]`, `/api/my-list/sync` as they are. They only touch `my_animes` and cost nothing to keep.
- **When the mobile app resumes:**
  - Add `GET /api/schedule?from=&to=` and `GET /api/anime/[id]` that return catalog rows, so the app stops calling AniList directly too.
  - Have the sync endpoint return list entries joined with `anime` data.
  - Do RLS option B (§8).

---

## 11. Phases

### Phase 1 — Own the data (reliability; ship before the redesign)

1. Neon branch for development.
2. Add `anime`, `airing_episode`, `sync_state` to the schema. Generate the migration.
3. `src/lib/anilist/` client with retry and backoff, plus a mapper to database rows.
4. `/api/cron/sync-schedule` with `CRON_SECRET`, plus `vercel.json` cron (daily).
5. `src/lib/catalog.ts` and `src/lib/my-list.ts`. Switch `/calendar`, `/my-anime/*`, `/anime/[id]` to read from the database.
6. Run the sync manually against the branch, verify the pages, then apply the migration to production and deploy.
7. Decide RLS option A or B.

**Done when:** blocking `graphql.anilist.co` locally (for example, with a hosts entry) leaves every page working.

### Phase 2 — Cut scope

1. Move the schedule to `/`. Add redirects for `/calendar` and `/search`.
2. Delete the home and search routes, their components, and the related actions and queries.
3. Remove Redis and swap in `"use cache"` / `cacheTag` and `revalidateTag` from the sync job.
4. Prune unused dependencies and `ui/*` files. Update the `Header` navigation.
5. **Move the sync from a legacy cron job to Vercel Schedules** (§4): swap `crons` for `schedules` in `vercel.json` (every 6h, `requestMethod: "GET"`), deploy, check the schedule appears, and run it once from the dashboard.
6. **Fix the Preview `DATABASE_URL`** (password authentication fails on previews). Then decide whether previews get their own Neon branch with the migration applied and a preview schedule turned on.

**Done when:** `npm run build` and `npm run lint` pass, nothing in `src/` imports a deleted module, and the `sync-schedule` Schedule shows a successful run in its execution history.

### Phase 3 — Schedule redesign

**Before starting phase 3:**

- The local Neon dev branch (`.env.local`) was set to expire 2026-11-29 09:22. If it's gone, create a new branch from `main`, point `DATABASE_URL` at it, then run the migration, `npm run db:grants` and `npm run db:sync`.
- **Current state of the schedule page,** checked 2026-11-28. Item 1 is mostly done already: the server sends a window from 36h back to 8 days ahead (`getWeekSchedule`), and `AnimeCalendar` buckets shows into the viewer's local days. What's left: `AnimeCalendar` calls `new Date()` during render, so the server (UTC) and browser can disagree on "today" and the day labels. Compute the days after mount, or render the day list client-only. A "My List Only" toggle already exists, but it isn't saved anywhere; fold it into item 3's saved filters. The popularity cutoff is still hard-coded (`MIN_POPULARITY = 2000` in `src/app/(home)/page.tsx`).
- **For item 4,** `getSyncStatus()` in `src/lib/catalog.ts` already exists and is cached under the `catalog` tag; no page uses it yet.
- **For item 5,** `fetchMyList` already returns the next episode and its air time per entry. Phase 3 is also when `myAnimeTypes.Anime` gets replaced by the Drizzle row type.

**Items:**

1. Client-side local-day grouping (the timezone fix).
2. "Airing today" section with countdowns.
3. Filters saved in `localStorage`.
4. "Updated X ago" and the stale-data banner.
5. "Episodes behind" and next-air time on `/my-anime`.

### Phase 4 — Slim detail page

1. Rebuild `AnimeDetails` from the `anime` row plus upcoming episodes.
2. `notFound()` for anime that aren't in the database.

### Phase 5 — Later

- **Upcoming season tab:** extend the sync to pull `Page(media(season, seasonYear, status: NOT_YET_RELEASED))` for the next season into the same `anime` table, then add a `/upcoming` route.
- Mobile app (§10).

---

## 12. Open decisions

- [x] RLS: option B (proper RLS), done in phase 1.
- [x] Keep `@tanstack/react-query`? No, removed in phase 2.
- [ ] Popularity threshold default (currently 2000), and whether to expose it as a slider or a simple toggle.
- [ ] Sync frequency with Schedules: every 6h (`0 */6 * * *`) is proposed. Hourly also fits within Hobby's run allowance if faster delay updates are wanted.
