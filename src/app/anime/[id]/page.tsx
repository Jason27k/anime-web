import { getMyListEntry } from "@/app/actions";
import {
  getAnimeDetail,
  getUpcomingSchedule,
  isCatalogAnime,
} from "@/lib/catalog";
import AnimeDetails from "@/components/AnimeDetails";
import { auth } from "@clerk/nextjs/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import AnimeDetailLoading from "./loading-skeleton";

// Navigations here may block: the catalog check has to finish before anything
// streams, or unknown ids would get a 200 instead of a 404.
export const instant = false;

// Prerender the anime on this week's schedule. Cache Components needs at
// least one sample param here to let the page read `params` outside
// <Suspense>, which it must do to answer unknown ids with a real 404.
export async function generateStaticParams() {
  const schedule = await getUpcomingSchedule();
  const ids = [...new Set(schedule.map((s) => s.media.id))];
  // Fallback sample if the schedule is empty: any id works, unknown ones 404.
  return (ids.length ? ids : [1]).map((id) => ({ id: String(id) }));
}

async function AnimeDetailsContent({ id }: { id: number }) {
  const [anime, { userId }] = await Promise.all([getAnimeDetail(id), auth()]);

  // Only anime the sync job has stored are viewable; never fall back to
  // AniList from a page.
  if (!anime) notFound();

  const loggedIn = !!userId;
  const listEntry = loggedIn ? await getMyListEntry(id) : null;

  return (
    <AnimeDetails
      anime={anime}
      loggedIn={loggedIn}
      liked={listEntry !== null}
      listEntry={
        listEntry
          ? { status: listEntry.status, episode: listEntry.episode }
          : null
      }
    />
  );
}

const DetailsPage = async ({ params }: { params: Promise<{ id: string }> }) => {
  const raw = (await params).id;
  const id = Number(raw);

  // Decided before any <Suspense> (and with no loading.tsx), so the response
  // is a real 404 rather than a 200 "soft 404". The id check reads one cached
  // set, not the database.
  if (!/^\d+$/.test(raw) || !(await isCatalogAnime(id))) notFound();

  return (
    <Suspense fallback={<AnimeDetailLoading />}>
      <AnimeDetailsContent id={id} />
    </Suspense>
  );
};

export default DetailsPage;
