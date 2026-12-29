"use client";
import { Star, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { formatAiringTime } from "@/utils/timezone";

// Structural so both list-shaped and catalog-shaped
// (schedule) data fit.
type CardAnime = {
  id: number;
  title: {
    english?: string | null;
    romaji?: string | null;
    native?: string | null;
  };
  coverImage: { extraLarge: string };
  episodes?: number | null;
  nextAiringEpisode?: { episode: number } | null;
  averageScore?: number | null;
  popularity?: number;
};

// Column width at each grid breakpoint (see AnimeMediumFormatted): 1, 2, 3,
// 5, 4, 6, then 7 columns, capped by the 1750px container. Picks one of the
// widths in next.config.ts `images`.
const COVER_SIZES =
  "(max-width: 359px) 100vw, (max-width: 599px) 50vw, (max-width: 767px) 34vw, " +
  "(max-width: 899px) 20vw, (max-width: 1279px) 25vw, (max-width: 1535px) 17vw, 250px";

interface AnimeMediumResizableProps {
  anime: CardAnime;
  className?: string;
  airing?: number;
  /** Zone for the air time; omit to use the browser's. */
  timeZone?: string;
  /** Above the fold: load the cover right away instead of lazily. */
  eager?: boolean;
}

const AnimeMediumResizable = ({
  anime,
  className,
  airing,
  timeZone,
  eager = false,
}: AnimeMediumResizableProps) => {
  const image = anime.coverImage.extraLarge;
  // If the optimizer fails (e.g. Vercel's monthly limit returns 402), fall
  // back to AniList's original file rather than showing a broken cover.
  const [optimizeFailed, setOptimizeFailed] = useState(false);
  const title =
    anime.title.english ?? anime.title.romaji ?? anime.title.native ?? "";

  const airingString = airing ? formatAiringTime(airing, timeZone) : "";

  const score =
    anime.averageScore === null || !anime.averageScore
      ? null
      : anime.averageScore / 10;
  const members = anime.popularity ?? 0;

  return (
    <Link
      href={"/anime/" + anime.id}
      className={cn(
        className,
        "flex flex-col group cursor-pointer w-full min-w-0",
      )}
    >
      <div className="relative aspect-[2/3] rounded-lg overflow-hidden bg-surface-container-low mb-3 transition-transform duration-500 hover:scale-[1.03] shadow-lg hover:shadow-primary/10">
        <Image
          src={image}
          alt={title}
          fill
          sizes={COVER_SIZES}
          loading={eager ? "eager" : "lazy"}
          fetchPriority={eager ? "high" : "auto"}
          unoptimized={optimizeFailed}
          onError={() => setOptimizeFailed(true)}
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
        {airingString && (
          <span
            className="absolute top-2 left-2 text-white text-xs font-black tracking-tighter px-2 py-1 rounded"
            style={{ backgroundColor: "rgba(0,0,0,0.8)" }}
          >
            {airingString}
          </span>
        )}
        {score && (
          <div
            className="absolute bottom-2 right-2 flex items-center gap-1 text-primary px-2 py-1 rounded"
            style={{ backgroundColor: "rgba(0,0,0,0.8)" }}
          >
            <Star size={11} fill="currentColor" />
            <span className="text-xs font-black">{score}</span>
          </div>
        )}
      </div>
      <h2 className="text-sm font-bold text-foreground leading-snug group-hover:text-primary transition-colors mb-1 line-clamp-2">
        {title}
      </h2>
      <div className="flex items-center justify-between text-muted-foreground text-xs uppercase tracking-wider">
        <div className="flex items-center gap-1">
          <Users size={12} />
          <span>
            {members > 1000000
              ? Math.floor(members / 100000) / 10 + "M"
              : Math.floor(members / 1000) + "K"}
          </span>
        </div>
        {anime.nextAiringEpisode ? (
          <span>EP {anime.nextAiringEpisode.episode}</span>
        ) : anime.episodes ? (
          <span>{anime.episodes} EPS</span>
        ) : null}
      </div>
    </Link>
  );
};

export default AnimeMediumResizable;
