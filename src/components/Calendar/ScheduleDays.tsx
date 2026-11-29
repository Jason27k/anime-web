import { cookies } from "next/headers";
import { connection } from "next/server";
import { inRange } from "@/lib/catalog";
import type { ScheduleItem } from "@/lib/catalog-types";
import { isValidTimeZone, localDays, TZ_COOKIE } from "@/utils/timezone";
import AnimeDay from "./AnimeDay";
import ClientBucketedDays from "./ClientBucketedDays";

// Server halves of the schedule. Each reads the viewer's `tz` cookie (set by
// <TimezoneSync />), so each must sit in its own <Suspense>: today streams in
// first and small, and the rest of the week follows.
//
// Both receive the page's getUpcomingSchedule() promise. It was resolved while
// prerendering the static shell, so here it's reused without a DB query; these
// components only pick the viewer's days out of it.

const HOUR = 3600;
const DAY = 24 * HOUR;
const REST_DAYS = 6;

type Props = { schedule: Promise<ScheduleItem[]> };

/**
 * The viewer's zone, if the cookie holds a valid one. Also waits for the
 * request (`connection()`): reading cookies alone still allows a runtime
 * prerender, where reading the clock is an error.
 */
async function readTimeZone(): Promise<string | null> {
  const [store] = await Promise.all([cookies(), connection()]);
  const tz = store.get(TZ_COOKIE)?.value;
  return tz && isValidTimeZone(tz) ? tz : null;
}

/** Request time in seconds. Only call after `readTimeZone()`. */
function requestNowSec(): number {
  return Math.floor(Date.now() / 1000);
}

export async function TodaySchedule({ schedule }: Props) {
  const timeZone = await readTimeZone();
  const now = requestNowSec();

  if (!timeZone) {
    // Whatever the zone, today's local day lies within now ± 25h (DST
    // included); the browser buckets it.
    const items = inRange(await schedule, now - DAY - HOUR, now + DAY + HOUR);
    return <ClientBucketedDays items={items} skip={0} count={1} />;
  }

  const [today] = localDays(now * 1000, 1, { timeZone });
  return (
    <AnimeDay
      day={today.name}
      dateLabel={today.dateLabel}
      defaultExpanded
      priority
      airingSchedules={inRange(await schedule, today.start, today.end)}
      timeZone={timeZone}
    />
  );
}

export async function RestOfWeek({ schedule }: Props) {
  const timeZone = await readTimeZone();
  const now = requestNowSec();

  if (!timeZone) {
    // Tomorrow starts after now and the sixth day after it ends by now + 7d
    // (+1h for DST).
    const items = inRange(await schedule, now, now + 7 * DAY + HOUR);
    return <ClientBucketedDays items={items} skip={1} count={REST_DAYS} />;
  }

  const days = localDays(now * 1000, REST_DAYS, { skip: 1, timeZone });
  const items = await schedule;
  return (
    <div className="space-y-4">
      {days.map((day) => (
        <AnimeDay
          key={day.start}
          day={day.name}
          dateLabel={day.dateLabel}
          defaultExpanded={false}
          airingSchedules={inRange(items, day.start, day.end)}
          timeZone={timeZone}
        />
      ))}
    </div>
  );
}
