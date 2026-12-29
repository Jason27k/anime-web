"use client";
import { useState, useSyncExternalStore } from "react";
import type { ScheduleItem } from "@/lib/catalog-types";
import { localDays } from "@/utils/timezone";
import AnimeDay from "./AnimeDay";
import { DayRowsSkeleton, TodaySkeleton } from "./ScheduleSkeletons";

const noopSubscribe = () => () => {};

/**
 * Fallback for visitors without a `tz` cookie (their first visit): the
 * server can't tell where their days start, so it sends a window that covers
 * every timezone and the browser buckets it after hydration.
 */
export default function ClientBucketedDays({
  items,
  skip,
  count,
}: {
  items: ScheduleItem[];
  /** Days after today to start at (0 = today). */
  skip: number;
  count: number;
}) {
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  // Read once on the client; unused during SSR.
  const [now] = useState(() => Date.now());

  if (!hydrated) {
    return skip === 0 ? <TodaySkeleton /> : <DayRowsSkeleton count={count} />;
  }

  const days = localDays(now, count, { skip });
  const rows = days.map((day) => (
    <AnimeDay
      key={day.start}
      day={day.name}
      dateLabel={day.dateLabel}
      defaultExpanded={skip === 0}
      priority={skip === 0}
      airingSchedules={items.filter(
        (s) => s.airingAt >= day.start && s.airingAt < day.end,
      )}
    />
  ));
  return skip === 0 ? rows : <div className="space-y-4">{rows}</div>;
}
