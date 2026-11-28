import AnimeCalendar from "@/components/Calendar/AnimeCalendar";
import { fetchMyAnimeIds } from "../actions";
import { getWeekSchedule } from "@/lib/catalog";
import { auth } from "@clerk/nextjs/server";

const MIN_POPULARITY = 2000;

const WeeklyCalendar = async () => {
  const [{ userId }, ids, airingSchedules] = await Promise.all([
    auth(),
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
        loggedIn={!!userId}
        ids={ids}
      />
    </div>
  );
};

export default WeeklyCalendar;
