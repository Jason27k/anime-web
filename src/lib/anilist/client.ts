import "server-only";

const ANILIST_URL = "https://graphql.anilist.co";
const BACKOFF_MS = [2_000, 5_000];
const REQUEST_TIMEOUT_MS = 10_000;

export class AniListError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = "AniListError";
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function attemptQuery<T>(
  query: string,
  variables: Record<string, unknown> | undefined,
  timeoutMs: number,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(ANILIST_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ query, variables }),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    // Network error / timeout
    throw new AniListError(
      `AniList unreachable: ${(err as Error).message}`,
      true,
    );
  }

  if (!res.ok) {
    const retryAfter = Number(res.headers.get("retry-after"));
    throw new AniListError(
      `AniList request failed: ${res.status}`,
      res.status === 429 || res.status >= 500,
      Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(retryAfter, 60) * 1000
        : undefined,
    );
  }

  const body = (await res.json()) as {
    data?: T;
    errors?: { message: string }[];
  };
  if (body.errors?.length) {
    // A GraphQL error means the query/variables are wrong; retrying won't help.
    throw new AniListError(body.errors.map((e) => e.message).join("; "), false);
  }
  if (!body.data) throw new AniListError("AniList returned no data", true);
  return body.data;
}

/**
 * POST a GraphQL query to AniList, retrying 429 / 5xx / network failures with
 * backoff (honouring Retry-After). Only the sync job should call this.
 *
 * `deadline` (epoch ms) caps the whole call including retries, so the sync
 * stays inside the serverless function's time limit.
 */
export async function anilistQuery<T>(
  query: string,
  variables?: Record<string, unknown>,
  deadline = Infinity,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const remaining = deadline - Date.now();
    if (remaining < 1_000) {
      throw new AniListError("AniList sync time budget exhausted", false);
    }
    try {
      return await attemptQuery<T>(
        query,
        variables,
        Math.min(REQUEST_TIMEOUT_MS, remaining),
      );
    } catch (err) {
      const e = err as AniListError;
      if (!e.retryable || attempt >= BACKOFF_MS.length) throw e;
      const wait = e.retryAfterMs ?? BACKOFF_MS[attempt];
      if (Date.now() + wait >= deadline) throw e;
      await sleep(wait);
    }
  }
}
