"use client";
import { createContext, use, useState } from "react";
import type { ScheduleItem } from "@/lib/catalog-types";

export type ListState = { loggedIn: boolean; ids: number[] };

type ScheduleContextValue = {
  listPromise: Promise<ListState>;
  myListOnly: boolean;
  setMyListOnly: (v: boolean) => void;
};

const ScheduleContext = createContext<ScheduleContextValue | null>(null);

/**
 * Shares the "My List Only" filter across the separately streamed day
 * sections. The user's list arrives as a promise so it never blocks the
 * schedule itself: only the toggle waits for it.
 */
export function ScheduleProvider({
  listPromise,
  children,
}: {
  listPromise: Promise<ListState>;
  children: React.ReactNode;
}) {
  const [myListOnly, setMyListOnly] = useState(false);
  return (
    <ScheduleContext value={{ listPromise, myListOnly, setMyListOnly }}>
      {children}
    </ScheduleContext>
  );
}

function useSchedule() {
  const ctx = use(ScheduleContext);
  if (!ctx)
    throw new Error("useSchedule must be used inside <ScheduleProvider>");
  return ctx;
}

/** `items`, narrowed to the user's list when "My List Only" is on. */
export function useListFilter(items: ScheduleItem[]): ScheduleItem[] {
  const { listPromise, myListOnly } = useSchedule();
  // The toggle can only be switched on once the list has resolved, so this
  // `use` never suspends.
  if (!myListOnly) return items;
  const ids = new Set(use(listPromise).ids);
  return items.filter((s) => ids.has(s.media.id));
}

/** Render inside <Suspense>: waits for the user's list. */
export function MyListToggle() {
  const { listPromise, myListOnly, setMyListOnly } = useSchedule();
  const { loggedIn, ids } = use(listPromise);
  if (!loggedIn || ids.length === 0) return null;

  return (
    <button
      onClick={() => setMyListOnly(!myListOnly)}
      className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-bold border transition-colors ${
        myListOnly
          ? "bg-primary text-on-primary border-primary"
          : "bg-transparent text-muted-foreground border-outline-variant hover:text-foreground hover:border-primary/50"
      }`}
    >
      <span
        className={`w-2 h-2 rounded-full ${
          myListOnly ? "bg-on-primary" : "bg-muted-foreground"
        }`}
      />
      My List Only
    </button>
  );
}
