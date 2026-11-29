import { cookies } from "next/headers";
import { connection } from "next/server";
import { getScheduleRange, type ScheduleFilters } from "@/lib/catalog";
import { isValidTimeZone, localDays, TZ_COOKIE } from "@/utils/timezone";
import AnimeDay from "./AnimeDay";
import ClientBucketedDays from "./ClientBucketedDays";

// Server halves of the schedule. Each reads the viewer's `tz` cookie (set by
// <TimezoneSync />), so each must sit in its own <Suspense>: today streams in
// first and small, and the rest of the week follows.

const FILTERS: ScheduleFilters = { minPopularity: 2000, formats: ["TV", "ONA"] };
const HOUR = 3600;
const DAY = 24 * HOUR;
const REST_DAYS = 6;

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

/** Request time. Only call after `readTimeZone()`. */
function requestNow(): number {
  return Date.now();
}

/**
 * Hour-aligned now, in seconds, so the no-cookie windows share cache entries.
 * Local midnights fall on 15-minute boundaries, so the one extra hour on each
 * side of a window covers the rounding.
 */
function hourNow(): number {
  return Math.floor(requestNow() / 1000 / HOUR) * HOUR;
}

export async function TodaySchedule() {
  const timeZone = await readTimeZone();

  if (!timeZone) {
    // Whatever the zone, today's local day lies within now ± 24h (plus an
    // hour for DST and an hour for the rounding).
    const now = hourNow();
    const items = await getScheduleRange(now - DAY - 2 * HOUR, now + DAY + 2 * HOUR, FILTERS);
    return <ClientBucketedDays items={items} skip={0} count={1} />;
  }

  const [today] = localDays(requestNow(), 1, { timeZone });
  const items = await getScheduleRange(today.start, today.end, FILTERS);
  return (
    <AnimeDay
      day={today.name}
      dateLabel={today.dateLabel}
      defaultExpanded
      priority
      airingSchedules={items}
      timeZone={timeZone}
    />
  );
}

export async function RestOfWeek() {
  const timeZone = await readTimeZone();

  if (!timeZone) {
    // Tomorrow starts after now and the sixth day after it ends by now + 7d.
    const now = hourNow();
    const items = await getScheduleRange(now, now + 7 * DAY + 2 * HOUR, FILTERS);
    return <ClientBucketedDays items={items} skip={1} count={REST_DAYS} />;
  }

  const days = localDays(requestNow(), REST_DAYS, { skip: 1, timeZone });
  const items = await getScheduleRange(days[0].start, days[days.length - 1].end, FILTERS);
  return (
    <div className="space-y-4">
      {days.map((day) => (
        <AnimeDay
          key={day.start}
          day={day.name}
          dateLabel={day.dateLabel}
          defaultExpanded={false}
          airingSchedules={items.filter((s) => s.airingAt >= day.start && s.airingAt < day.end)}
          timeZone={timeZone}
        />
      ))}
    </div>
  );
}
