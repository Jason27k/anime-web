import { clerkMiddleware } from "@clerk/nextjs/server";
import type { NextFetchEvent, NextRequest } from "next/server";

const clerk = clerkMiddleware();

// ---- unknown anime ids ----
//
// Google still crawls /anime/<id> URLs from the old all-of-AniList site,
// about once a minute. Answering them here, before Next renders anything,
// means they cost no database query (each kept Neon's compute awake) and no
// ISR write (each rendered 404 would be cached per id, ~4-6 of Vercel
// Hobby's 200K monthly write units).

const ANIME_PATH = /^\/anime\/([^/]+)\/?$/;
const VALID_ID = /^[1-9]\d*$/;
const IDS_TTL_MS = 10 * 60 * 1000;
const RETRY_AFTER_FAILURE_MS = 60 * 1000;

let ids: Set<number> | null = null;
let idsUntil = 0;
let pending: Promise<void> | null = null;

function notFound() {
  return new Response(NOT_FOUND_HTML, {
    status: 404,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

/**
 * Where to fetch /api/catalog-ids from. In production, always the production
 * domain: requests can also arrive on the deployment's own URL
 * (anime-<hash>-….vercel.app), which Vercel Deployment Protection redirects
 * to an HTML login page. Elsewhere (previews, local) the request's origin;
 * on protected previews that fetch fails and the page decides instead.
 */
function idsOrigin(requestOrigin: string): string {
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return process.env.VERCEL_ENV === "production" && prod
    ? `https://${prod}`
    : requestOrigin;
}

/**
 * The catalog's ids, from the prerendered /api/catalog-ids (served by the
 * CDN, not the database), kept in this instance's memory for IDS_TTL_MS.
 * Null if they can't be fetched; callers then let the page decide.
 */
async function catalogIds(requestOrigin: string): Promise<Set<number> | null> {
  if (Date.now() < idsUntil) return ids;
  pending ??= (async () => {
    const url = new URL("/api/catalog-ids", idsOrigin(requestOrigin));
    try {
      // Never follow redirects: a redirect here means a login or error page.
      const res = await fetch(url, { redirect: "manual" });
      const type = res.headers.get("content-type") ?? "";
      if (!res.ok || !type.includes("application/json")) {
        throw new Error(`HTTP ${res.status} (${type || "no content-type"})`);
      }
      const body: unknown = await res.json();
      if (!Array.isArray(body) || !body.every(Number.isInteger)) {
        throw new Error("response is not an array of ids");
      }
      ids = new Set(body as number[]);
      idsUntil = Date.now() + IDS_TTL_MS;
    } catch (err) {
      console.error(`catalog ids fetch failed (${url}):`, err);
      ids = null;
      idsUntil = Date.now() + RETRY_AFTER_FAILURE_MS;
    } finally {
      pending = null;
    }
  })();
  await pending;
  return ids;
}

const NOT_FOUND_HTML = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Anime not found | AnimeTrove</title></head>
<body style="font-family:system-ui,sans-serif;background:#0e0e10;color:#e5e1e6;display:grid;place-items:center;min-height:100vh;margin:0">
<main style="text-align:center"><h1>Anime not found</h1>
<p>AnimeTrove now covers this week's airing schedule.</p>
<p><a href="/" style="color:#c4b5fd">See the schedule</a></p></main></body></html>`;

export default async function proxy(
  request: NextRequest,
  event: NextFetchEvent,
) {
  const match = ANIME_PATH.exec(request.nextUrl.pathname);
  if (match) {
    const id = match[1];
    if (!VALID_ID.test(id)) {
      return notFound();
    }

    const known = await catalogIds(request.nextUrl.origin);
    if (known && !known.has(Number(match[1]))) {
      return notFound();
    }
  }
  return clerk(request, event);
}

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params.
    // Also skip /api/catalog-ids: the proxy fetches it itself (no auth
    // needed), and running the proxy again for that fetch is a wasted
    // invocation, often a cold start.
    "/((?!_next|api/catalog-ids|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes, except /api/catalog-ids
    "/(api(?!/catalog-ids)|trpc)(.*)",
  ],
};
