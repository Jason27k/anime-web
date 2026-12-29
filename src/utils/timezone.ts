// Timezone-aware day bucketing, shared by the server (which learns the
// viewer's zone from the `tz` cookie) and the browser (which uses its own).
// No server-only imports: client components use this too.

export const TZ_COOKIE = "tz";

export type LocalDay = {
  /** Unix seconds, inclusive */
  start: number;
  /** Unix seconds, exclusive */
  end: number;
  /** "Monday" */
  name: string;
  /** "November 29" */
  dateLabel: string;
};

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const partsFormatters = new Map<string, Intl.DateTimeFormat>();

/** Wall-clock fields of `ms` in `timeZone`. */
function wallClock(ms: number, timeZone: string) {
  let fmt = partsFormatters.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    partsFormatters.set(timeZone, fmt);
  }
  const p: Record<string, number> = {};
  for (const { type, value } of fmt.formatToParts(ms)) {
    if (type !== "literal") p[type] = Number(value);
  }
  return p as {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
    second: number;
  };
}

/** How far `timeZone` is ahead of UTC at instant `ms`, in ms. */
function offsetAt(ms: number, timeZone: string): number {
  const w = wallClock(ms, timeZone);
  const asUtc = Date.UTC(
    w.year,
    w.month - 1,
    w.day,
    w.hour,
    w.minute,
    w.second,
  );
  return asUtc - Math.floor(ms / 1000) * 1000;
}

/** The instant local midnight starts on y-m-d (month 1-based, may overflow). */
function zonedMidnight(
  year: number,
  month: number,
  day: number,
  timeZone: string,
): number {
  const guess = Date.UTC(year, month - 1, day);
  // Two passes settle the offset, including across a DST change.
  const first = guess - offsetAt(guess, timeZone);
  return guess - offsetAt(first, timeZone);
}

/**
 * `count` consecutive local days, starting `skip` days after the one that
 * contains `nowMs`. With no `timeZone`, uses the runtime's own zone, which is
 * only meaningful in the browser.
 */
export function localDays(
  nowMs: number,
  count: number,
  { skip = 0, timeZone }: { skip?: number; timeZone?: string } = {},
): LocalDay[] {
  const zone = timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = wallClock(nowMs, zone);
  const labelFmt = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    month: "long",
    day: "numeric",
  });
  const nameFmt = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    weekday: "long",
  });

  return Array.from({ length: count }, (_, i) => {
    const d = today.day + skip + i;
    const startMs = zonedMidnight(today.year, today.month, d, zone);
    const endMs = zonedMidnight(today.year, today.month, d + 1, zone);
    // Label from midday, safely inside the day whatever DST does.
    const mid = (startMs + endMs) / 2;
    return {
      start: startMs / 1000,
      end: endMs / 1000,
      name: nameFmt.format(mid),
      dateLabel: labelFmt.format(mid),
    };
  });
}

/** "9:30 PM" in `timeZone` (the runtime's own zone when omitted). */
export function formatAiringTime(unixSec: number, timeZone?: string): string {
  return new Date(unixSec * 1000).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "numeric",
    timeZone,
  });
}
