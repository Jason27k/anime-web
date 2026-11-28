import AnimeCalendar from "@/components/Calendar/AnimeCalendar";
import { fetchMyAnimeIds } from "../actions";
import { getWeekSchedule } from "@/lib/catalog";
import { currentUser } from "@clerk/nextjs/server";

const MIN_POPULARITY = 2000;

const WeeklyCalendar = async () => {
  const [user, ids, airingSchedules] = await Promise.all([
    currentUser(),
    fetchMyAnimeIds(),
    getWeekSchedule({
      minPopularity: MIN_POPULARITY,
      formats: ["TV", "ONA"],
    }),
  ]);

  return (
    <div className="">
      <AnimeCalendar
        airingSchedules={airingSchedules}
        loggedIn={!!user?.id}
        ids={ids}
      />
    </div>
  );
};

export default WeeklyCalendar;
