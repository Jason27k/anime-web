"use client";
import { useState } from "react";
import {
  Star,
  Plus,
  ExternalLinkIcon,
  ChevronDown,
  ChevronUp,
  Play,
  Users,
  CalendarClock,
} from "lucide-react";
import { displayTitle, type AnimeDetail } from "@/lib/catalog-types";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@radix-ui/react-collapsible";
import AnimeSheet from "./AnimeSheet";
import { AnimeStatus } from "@/lib/api-client";
import { Button } from "@/components/ui/button";

interface AnimeDetailProps {
  anime: AnimeDetail;
  loggedIn: boolean;
  liked: boolean;
  listEntry?: { status: AnimeStatus; episode: number | null } | null;
}

const seasonLabels: Record<string, string> = {
  WINTER: "Winter",
  SPRING: "Spring",
  SUMMER: "Summer",
  FALL: "Fall",
};

const statusConfig: Record<string, { label: string; dot: string }> = {
  RELEASING: { label: "Currently Airing", dot: "bg-green-500 animate-pulse" },
  FINISHED: { label: "Finished", dot: "bg-muted-foreground" },
  NOT_YET_RELEASED: { label: "Not Yet Released", dot: "bg-blue-500" },
  CANCELLED: { label: "Cancelled", dot: "bg-red-500" },
};

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-3xl font-bold mb-6 flex items-center gap-3">
      <span className="w-8 h-1 bg-primary rounded-full shrink-0" />
      {children}
    </h2>
  );
}

export default function AnimeDetails({
  anime,
  loggedIn,
  liked,
  listEntry,
}: AnimeDetailProps) {
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [linkCollapsed, setLinkCollapsed] = useState(false);

  const title = displayTitle({
    english: anime.titleEnglish,
    romaji: anime.titleRomaji,
    native: anime.titleNative,
  });

  const heroImage = anime.bannerImage || anime.coverImage;
  const score = anime.averageScore
    ? (anime.averageScore / 10).toFixed(1)
    : null;
  const mainStudio = anime.studio;
  const streamingLinks = anime.externalLinks.filter(
    (l) => l.type === "STREAMING",
  );
  const mainStreamingLink =
    streamingLinks.find(
      (l) =>
        l.site === "Crunchyroll" || l.site === "Netflix" || l.site === "HIDIVE",
    ) ?? streamingLinks[0];
  const officialSiteLink = anime.externalLinks.find((l) => l.type === "INFO");

  const seasonLabel = anime.season ? seasonLabels[anime.season] : null;
  const statusInfo = (anime.status && statusConfig[anime.status]) || {
    label: anime.status ?? "Unknown",
    dot: "bg-muted-foreground",
  };

  const popularityLabel =
    anime.popularity > 1_000_000
      ? (Math.floor(anime.popularity / 100_000) / 10).toFixed(1) + "M"
      : Math.floor(anime.popularity / 1_000) + "K";

  return (
    <div>
      {/* ── Cinematic Hero ── */}
      <section className="relative w-[calc(100%+2.5rem)] -mx-5 -mt-6 lg:w-[calc(100%+5rem)] lg:-mx-10 xl:w-[calc(100%+8.5rem)] xl:-mx-17 2xl:w-[calc(100%+12rem)] 2xl:-mx-24 min-[1750px]:mx-0 min-[1750px]:w-full h-[480px] md:h-[580px] overflow-hidden flex items-end pb-16 px-5 lg:px-10 xl:px-17 2xl:px-24">
        {/* Background */}
        <div className="absolute inset-0 z-0">
          <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent z-10" />
          <div className="absolute inset-0 bg-gradient-to-r from-background via-transparent to-transparent z-10" />
          <img
            src={heroImage}
            alt={title}
            className="w-full h-full object-cover object-top scale-105"
          />
        </div>

        {/* Hero text */}
        <div className="relative z-20 max-w-4xl">
          <div className="flex items-center gap-4 mb-4">
            {seasonLabel && anime.seasonYear && (
              <span className="bg-primary/20 text-primary border border-primary/20 px-3 py-1 rounded-full text-xs font-bold tracking-widest uppercase">
                {seasonLabel} {anime.seasonYear}
              </span>
            )}
            {score && (
              <div className="flex items-center gap-1 text-primary">
                <Star size={16} fill="currentColor" />
                <span className="font-bold text-lg">{score}</span>
              </div>
            )}
          </div>

          <h1 className="text-5xl md:text-7xl font-black tracking-tighter text-foreground uppercase mb-4 leading-[0.9] line-clamp-3">
            {title}
          </h1>

          <div className="flex flex-wrap gap-3 mt-6">
            {mainStreamingLink ? (
              <a
                href={mainStreamingLink.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 bg-gradient-to-br from-primary to-primary/70 text-background font-bold px-6 py-3 rounded-lg hover:brightness-110 active:scale-95 transition-all"
              >
                <Play size={18} fill="currentColor" /> Watch Now
              </a>
            ) : null}
            {loggedIn && (
              <button
                onClick={() => setAddSheetOpen(true)}
                className="flex items-center gap-2 bg-white/5 backdrop-blur-md border border-outline-variant/30 text-foreground font-bold px-6 py-3 rounded-lg hover:bg-white/10 active:scale-95 transition-all"
              >
                <Plus size={18} />
                {liked ? "Edit My List" : "Add to Watchlist"}
              </button>
            )}
            {officialSiteLink && (
              <a
                href={officialSiteLink.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 bg-white/5 backdrop-blur-md border border-outline-variant/30 text-foreground font-bold px-6 py-3 rounded-lg hover:bg-white/10 active:scale-95 transition-all"
              >
                <ExternalLinkIcon size={16} /> Official Site
              </a>
            )}
          </div>
        </div>
      </section>

      {/* ── Main Content Grid ── */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-12 pb-24 -mt-8 relative z-10">
        {/* Sidebar */}
        <aside className="lg:col-span-3">
          <div className="sticky top-20 space-y-6">
            {/* Portrait */}
            <div className="hidden lg:block aspect-[2/3] rounded-xl overflow-hidden shadow-2xl border border-outline-variant/10 group">
              <img
                src={anime.coverImage}
                alt={title}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
              />
            </div>

            {/* Stats */}
            <div className="bg-surface-container-low p-6 rounded-xl space-y-5">
              {mainStudio && (
                <div className="space-y-1">
                  <span className="block text-[10px] font-bold text-primary tracking-[0.15em] uppercase">
                    Studio
                  </span>
                  <span className="text-foreground font-medium">
                    {mainStudio}
                  </span>
                </div>
              )}
              {anime.episodes && (
                <div className="space-y-1">
                  <span className="block text-[10px] font-bold text-primary tracking-[0.15em] uppercase">
                    Episodes
                  </span>
                  <span className="text-foreground font-medium">
                    {anime.episodes}
                    {anime.status === "RELEASING" ? " (Ongoing)" : ""}
                  </span>
                </div>
              )}
              {anime.duration && (
                <div className="space-y-1">
                  <span className="block text-[10px] font-bold text-primary tracking-[0.15em] uppercase">
                    Duration
                  </span>
                  <span className="text-foreground font-medium">
                    {anime.duration} min per ep
                  </span>
                </div>
              )}
              <div className="space-y-1">
                <span className="block text-[10px] font-bold text-primary tracking-[0.15em] uppercase">
                  Status
                </span>
                <span className="text-foreground font-medium flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${statusInfo.dot}`}
                  />
                  {statusInfo.label}
                </span>
              </div>
              {score && (
                <div className="space-y-1">
                  <span className="block text-[10px] font-bold text-primary tracking-[0.15em] uppercase">
                    Score
                  </span>
                  <span className="text-foreground font-medium flex items-center gap-1">
                    <Star
                      size={14}
                      className="text-primary"
                      fill="currentColor"
                    />
                    {score}
                  </span>
                </div>
              )}
              <div className="space-y-1">
                <span className="block text-[10px] font-bold text-primary tracking-[0.15em] uppercase">
                  Popularity
                </span>
                <span className="text-foreground font-medium flex items-center gap-1">
                  <Users size={14} className="text-primary" />
                  {popularityLabel}
                </span>
              </div>
              {anime.format && (
                <div className="space-y-1">
                  <span className="block text-[10px] font-bold text-primary tracking-[0.15em] uppercase">
                    Format
                  </span>
                  <span className="text-foreground font-medium">
                    {anime.format}
                  </span>
                </div>
              )}
              {anime.genres.length > 0 && (
                <div className="space-y-2">
                  <span className="block text-[10px] font-bold text-primary tracking-[0.15em] uppercase">
                    Genres
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {anime.genres.map((genre) => (
                      <span
                        key={genre}
                        className="text-[11px] px-2 py-0.5 rounded bg-surface-container-high text-muted-foreground"
                      >
                        {genre}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Trailer */}
            {anime.trailer?.site === "youtube" && anime.trailer?.id && (
              <div className="rounded-xl overflow-hidden">
                <p className="text-[10px] font-bold text-primary tracking-[0.15em] uppercase mb-3">
                  Trailer
                </p>
                <div className="aspect-video rounded-xl overflow-hidden">
                  <iframe
                    src={`https://www.youtube.com/embed/${anime.trailer.id}`}
                    allowFullScreen
                    className="w-full h-full"
                  />
                </div>
              </div>
            )}

            {/* External Links */}
            {anime.externalLinks.length > 0 && (
              <Collapsible open={linkCollapsed} onOpenChange={setLinkCollapsed}>
                <CollapsibleTrigger className="w-full flex items-center justify-between py-2">
                  <span className="text-[10px] font-bold text-primary tracking-[0.15em] uppercase">
                    Links
                  </span>
                  {linkCollapsed ? (
                    <ChevronUp size={16} className="text-muted-foreground" />
                  ) : (
                    <ChevronDown size={16} className="text-muted-foreground" />
                  )}
                </CollapsibleTrigger>
                <CollapsibleContent className="space-y-2 mt-2">
                  {anime.externalLinks.map((link) => (
                    <Button
                      key={link.url}
                      className="w-full"
                      variant="outline"
                      asChild
                      size="sm"
                    >
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLinkIcon size={14} className="mr-2" />{" "}
                        {link.site}
                      </a>
                    </Button>
                  ))}
                </CollapsibleContent>
              </Collapsible>
            )}
          </div>
        </aside>

        {/* Main Column */}
        <div className="lg:col-span-9 space-y-16">
          {/* Synopsis */}
          <section>
            <SectionHeading>Synopsis</SectionHeading>
            <div className="bg-surface-container-low p-8 rounded-2xl">
              <div
                className="text-lg text-muted-foreground leading-[1.8] prose-invert [&>p:first-child::first-letter]:text-5xl [&>p:first-child::first-letter]:font-black [&>p:first-child::first-letter]:mr-3 [&>p:first-child::first-letter]:float-left [&>p:first-child::first-letter]:text-primary"
                dangerouslySetInnerHTML={{
                  __html: anime.description || "No synopsis available.",
                }}
              />
            </div>
          </section>

          {/* Upcoming episodes */}
          {anime.upcomingEpisodes.length > 0 && (
            <section>
              <SectionHeading>Upcoming Episodes</SectionHeading>
              <ul className="bg-surface-container-low rounded-2xl divide-y divide-outline-variant/10">
                {anime.upcomingEpisodes.map((ep) => (
                  <li
                    key={ep.episode}
                    className="flex items-center justify-between px-6 py-4"
                  >
                    <span className="font-bold text-foreground">
                      Episode {ep.episode}
                    </span>
                    <span className="flex items-center gap-2 text-muted-foreground text-sm">
                      <CalendarClock size={14} className="text-primary" />
                      {new Date(ep.airingAt * 1000).toLocaleString("en-US", {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </section>

      {/* AnimeSheet */}
      {loggedIn && (
        <AnimeSheet
          open={addSheetOpen}
          onOpenChange={setAddSheetOpen}
          animeId={anime.id}
          animeTitle={title}
          totalEpisodes={anime.episodes ?? null}
          coverImage={anime.coverImage}
          isInList={liked}
          currentStatus={listEntry?.status}
          currentEpisode={listEntry?.episode}
          isAnimeFinishedAiring={!anime.nextAiringEpisode}
        />
      )}
    </div>
  );
}
