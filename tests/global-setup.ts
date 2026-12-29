import { clerkSetup } from "@clerk/testing/playwright";
import type { FullConfig } from "@playwright/test";

export default async function globalSetup(config: FullConfig) {
  // Fetches a Clerk testing token, which lets the tests past bot detection.
  await clerkSetup();
  if (process.env.CI) await syncSchedule(config.projects[0].use.baseURL!);
}

// Nothing else keeps the test database's schedule current, and the tests need
// shows airing today. If AniList is down, carry on with what's stored.
async function syncSchedule(baseURL: string) {
  try {
    const res = await fetch(`${baseURL}/api/cron/sync-schedule`, {
      headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
      signal: AbortSignal.timeout(90_000),
    });
    console.log(`Schedule sync: HTTP ${res.status} ${await res.text()}`);
  } catch (err) {
    console.warn("Schedule sync failed:", err);
  }
}
