import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import { fetchMyAnimeIds } from "../actions";
import { getUpcomingSchedule } from "@/lib/catalog";
import {
  MyListToggle,
  ScheduleProvider,
  type ListState,
} from "@/components/Calendar/ScheduleContext";
import { RestOfWeek, TodaySchedule } from "@/components/Calendar/ScheduleDays";
import {
  DayRowsSkeleton,
  TodaySkeleton,
} from "@/components/Calendar/ScheduleSkeletons";
import TimezoneSync from "@/components/Calendar/TimezoneSync";

async function getListState(): Promise<ListState> {
  try {
    const { userId } = await auth();
    if (!userId) return { loggedIn: false, ids: [] };
    return { loggedIn: true, ids: await fetchMyAnimeIds() };
  } catch {
    return { loggedIn: false, ids: [] };
  }
}

// Nothing here awaits, so the header and skeletons are the prerendered
// static shell. Three holes stream in independently: today (small, first),
// the rest of the week, and the user's list (only the toggle waits on it).
export default function SchedulePage() {
  const listPromise = getListState();
  // Started here, outside the cookie-dependent holes, so it resolves during
  // the static prerender and requests reuse that result instead of querying
  // the database (see getUpcomingSchedule).
  const schedule = getUpcomingSchedule();

  return (
    <ScheduleProvider listPromise={listPromise}>
      <TimezoneSync />
      <div className="flex flex-col w-full">
        <header className="mb-16">
          <div className="flex items-baseline gap-4 mb-2">
            <span className="text-primary text-sm font-bold tracking-[0.2em] uppercase">
              Schedule
            </span>
            <div className="h-px flex-grow bg-gradient-to-r from-primary/30 to-transparent" />
          </div>
          <h1 className="text-6xl md:text-8xl font-black tracking-tighter text-foreground mb-4">
            WEEKLY PREMIERES
          </h1>
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <p className="text-muted-foreground max-w-xl text-lg leading-relaxed">
              All times are displayed in your local timezone.
            </p>
            <Suspense fallback={null}>
              <MyListToggle />
            </Suspense>
          </div>
        </header>

        <div className="space-y-4">
          <Suspense fallback={<TodaySkeleton />}>
            <TodaySchedule schedule={schedule} />
          </Suspense>
          <Suspense fallback={<DayRowsSkeleton />}>
            <RestOfWeek schedule={schedule} />
          </Suspense>
        </div>
      </div>
    </ScheduleProvider>
  );
}
