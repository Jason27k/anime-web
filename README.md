# AnimeTrove

A weekly anime airing schedule, with an account to track what you're watching.

Live at [animetrove.com](https://animetrove.com).

## Features

- **Weekly schedule:** this week's airing TV and ONA episodes, shown in your own time zone, with today streamed in first.
- **Anime pages:** a detail page for each show in the catalog, with its next few episodes.
- **Accounts:** sign up and sign in with email and password or an emailed code (Clerk).
- **My anime:** save shows to a personal list and sort them into watching, finished and dropped.
- **Display settings:** card size, grid density and what each card shows, saved in the browser.

## Tech stack

- Next.js 16 (App Router, Cache Components), React 19, TypeScript
- Tailwind CSS 4 and Radix UI
- Neon Postgres with Drizzle ORM
- Clerk for auth
- AniList GraphQL API for anime data
- Vercel for hosting, scheduled jobs and analytics

## How it works

- **Data:** a scheduled job (`/api/cron/sync-schedule`) runs every 6 hours. It pulls the airing schedule from AniList's GraphQL API and stores the anime and episodes in Neon, from one day back to two weeks ahead. Pages read only from the database, never from AniList.
- **Caching:** the schedule is cached and built into the page's static shell, so most visits never touch the database. The sync job clears the cache when it writes new data.
- **Hidden anime:** `npm run anime:hide -- <id> https://your-deployment.vercel.app` takes a show off the schedule, and `anime:unhide` puts it back. The id is the number in its `/anime/<id>` URL; that page stays reachable.
- **User lists:** each list query runs as the signed-in user, with row-level security enforced in Postgres.
- **Unknown ids:** the proxy (`src/proxy.ts`) checks `/anime/<id>` requests against a cached list of every id in the catalog and returns a plain 404 for anything else, before Next renders a page or queries the database. See "The crawler incident" below.

## Running locally

You'll need Node.js and a Neon Postgres database with the `authenticated` role and the `pg_session_jwt` extension.

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env.local` with these variables:

   | Variable                            | What it's for                                      |
   | ----------------------------------- | -------------------------------------------------- |
   | `DATABASE_URL`                      | Neon connection string                             |
   | `CRON_SECRET`                       | Any long random string; protects the sync endpoint |
   | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key                              |
   | `CLERK_SECRET_KEY`                  | Clerk secret key                                   |
   | `NEXT_PUBLIC_CLERK_SIGN_IN_URL`     | `/sign-in`                                         |
   | `NEXT_PUBLIC_CLERK_SIGN_UP_URL`     | `/sign-up`                                         |

3. Create the tables and grants:

   ```bash
   npm run db:push
   npm run db:grants
   ```

4. Start the dev server, then fill the database from AniList in a second terminal:

   ```bash
   npm run dev
   npm run db:sync
   ```

Then open http://localhost:3000.

## Tests

- **Unit tests (Vitest):** the proxy's id check and its cache, day boundaries across time zones and daylight saving, and how AniList data is turned into database rows. They need no setup:

  ```bash
  npm test
  ```

- **End-to-end tests (Playwright):** unknown ids, signing in, opening an anime from the schedule, and adding to and removing from a signed-in user's list, all in a real browser:

  ```bash
  npx playwright install chromium   # first time only
  npm run test:e2e
  ```

The end-to-end tests write to a real database, so they need their own settings in `.env.e2e`:

| Variable                                                         | What it's for                                                                   |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                   | A separate Neon branch; the tests refuse to run against the one in `.env.local` |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`          | Keys from a Clerk development instance                                          |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | `/sign-in` and `/sign-up`                                                       |
| `USER_EMAIL`                                                     | An existing user in that Clerk instance, with a `+clerk_test` address           |
| `PASSWORD`                                                       | That user's password                                                            |

Playwright starts its own dev server, so stop `npm run dev` first.

## Why I built it, and how it changed

I started AnimeTrove to learn Next.js and how to work with REST APIs. Somewhere along the way I began using it myself, to keep track of what I'm watching.

The first version used the Jikan API, but I kept hitting its rate limits, so I rewrote it to use AniList and learned GraphQL in the process. Then I added accounts, because I wanted to learn how auth works, and a Neon database to store each user's list.

The latest rewrite cut the site down from anime discovery plus a schedule to just the schedule. Visitors were requesting so many different anime that the site easily went past AniList's limits. Discovery wasn't something I really wanted to run, and other sites already do it better. Now the schedule lives in my own database, and the site only serves the anime it has.

## The crawler incident

In December 2026, my Neon usage jumped. The database had only held user lists, mostly my own, and used under 10 compute hours a month. Then it reached about 46 within two or three days, because it was barely ever going to sleep.

The cause was Google. About once a minute, it was still crawling `/anime/<id>` links from the old version of the site, which covered all of AniList. Those pages answered with a "not found" page but a 200 status, and each request looked the id up in Neon. The database suspends after 5 idle minutes, and it never got them. It was on pace for about 180 compute hours, against the free tier's 100.

The fix ([PR #9](https://github.com/Jason27k/anime-web/pull/9)) was to return a real 404 for ids the site doesn't have. The proxy checks each id against a cached list and answers unknown ones before Next renders anything, so they no longer cost a database query. It also means Next doesn't cache a "not found" page for every unknown id, which at that rate could have used up Vercel's monthly cache write limit and paused the project.
