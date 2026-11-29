"use client";
import AnimeMediumResizable from "./Cards/AnimeCardMediumResizable";
import { AnimeCardData } from "@/utils/anilistTypes";
import type { ScheduleItem } from "@/lib/catalog-types";

// Enough to fill the first screen at the widest grid (7 columns).
const EAGER_COVERS = 7;

export const AnimeMediumFormatted = ({
  animeData,
  airingSchedules,
  timeZone,
  priority,
}: {
  animeData?: AnimeCardData[];
  airingSchedules?: ScheduleItem[];
  timeZone?: string;
  priority?: boolean;
}) => {
  return (
    <div className="grid grid-cols-1 min-[360px]:grid-cols-2 min-[600px]:grid-cols-3 min-[900px]:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3 md:gap-5 xl:gap-8 justify-center">
      {airingSchedules
        ? airingSchedules.map((schedule, i) => (
            <AnimeMediumResizable
              anime={schedule.media}
              key={`${schedule.media.id}-${schedule.episode}`}
              airing={schedule.airingAt}
              timeZone={timeZone}
              eager={priority && i < EAGER_COVERS}
            />
          ))
        : animeData &&
          animeData.map((anime: AnimeCardData) => (
            <AnimeMediumResizable
              anime={anime}
              key={anime.id}
            />
          ))}
    </div>
  );
};
