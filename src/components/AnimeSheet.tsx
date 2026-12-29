"use client";

import {
  useState,
  useCallback,
  useSyncExternalStore,
  useTransition,
} from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import {
  updateAnimeProgress,
  removeFromMyListWithRevalidation,
  addToMyList,
} from "@/app/actions";
import { AnimeStatus } from "@/lib/api-client";
import {
  Loader2,
  Trash2,
  Check,
  Play,
  X,
  Plus,
  PartyPopper,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";

interface AnimeSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  animeId: number;
  animeTitle: string;
  totalEpisodes: number | null;
  coverImage?: string;
  // For edit mode (anime already in list)
  currentEpisode?: number | null;
  currentStatus?: AnimeStatus;
  isAnimeFinishedAiring?: boolean;
  // For add mode (anime not in list)
  isInList?: boolean;
  // Callback when anime is added/removed (for updating local state)
  onSuccess?: (action: "added" | "removed" | "updated") => void;
}

function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export default function AnimeSheet({
  open,
  onOpenChange,
  animeId,
  animeTitle,
  totalEpisodes,
  coverImage,
  currentEpisode,
  currentStatus,
  isAnimeFinishedAiring = false,
  isInList = false,
  onSuccess,
}: AnimeSheetProps) {
  // Determine mode: if we have currentStatus, we're editing; otherwise adding
  const isEditMode = isInList || currentStatus !== undefined;

  const [episode, setEpisode] = useState(currentEpisode || 1);
  const [status, setStatus] = useState<AnimeStatus>(
    currentStatus || "WATCHING",
  );
  const [isPending, startTransition] = useTransition();
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [prevOpen, setPrevOpen] = useState(open);

  // Reset state when sheet opens — done during render to avoid cascading effects
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) {
      setEpisode(currentEpisode || 1);
      setStatus(currentStatus || "WATCHING");
      setShowDeleteConfirm(false);
    }
  }

  const isDesktop = useMediaQuery("(min-width: 768px)");
  const maxEpisodes = totalEpisodes || 12;

  // When status changes to COMPLETED, set episode to max
  const handleStatusChange = (newStatus: AnimeStatus) => {
    setStatus(newStatus);
    if (newStatus === "COMPLETED" && totalEpisodes) {
      setEpisode(totalEpisodes);
    }
  };

  // When episode reaches max and anime is finished airing, auto-complete
  const handleEpisodeChange = (newEpisode: number) => {
    setEpisode(newEpisode);
    if (
      newEpisode === maxEpisodes &&
      isAnimeFinishedAiring &&
      totalEpisodes &&
      status !== "COMPLETED"
    ) {
      setStatus("COMPLETED");
    }
  };

  const handleSave = () => {
    startTransition(async () => {
      if (isEditMode) {
        // Update existing entry
        const result = await updateAnimeProgress(animeId, episode, status);
        if (result.success) {
          onOpenChange(false);
          onSuccess?.("updated");

          if (status === "COMPLETED") {
            toast.success("Completed!", {
              description: `You finished ${animeTitle}`,
              icon: <PartyPopper className="h-4 w-4" />,
            });
          } else if (status === "DROPPED") {
            toast("Dropped", {
              description: `Removed ${animeTitle} from watching`,
              icon: <AlertCircle className="h-4 w-4 text-zinc-400" />,
            });
          } else {
            toast.success("Progress saved", {
              description: `Episode ${episode}${totalEpisodes ? ` of ${totalEpisodes}` : ""}`,
            });
          }
        }
      } else {
        // Add new entry
        const statusMap: Record<
          AnimeStatus,
          "watching" | "completed" | "dropped"
        > = {
          WATCHING: "watching",
          COMPLETED: "completed",
          DROPPED: "dropped",
        };
        const result = await addToMyList(
          animeId,
          statusMap[status],
          totalEpisodes,
          true,
          episode,
        );
        if (result.success) {
          onOpenChange(false);
          onSuccess?.("added");

          if (status === "COMPLETED") {
            toast.success("Added as Completed!", {
              description: animeTitle,
              icon: <PartyPopper className="h-4 w-4" />,
            });
          } else if (status === "DROPPED") {
            toast("Added as Dropped", {
              description: animeTitle,
              icon: <AlertCircle className="h-4 w-4 text-zinc-400" />,
            });
          } else {
            toast.success("Added to Watching", {
              description: `Episode ${episode}${totalEpisodes ? ` of ${totalEpisodes}` : ""}`,
              icon: <Plus className="h-4 w-4" />,
            });
          }
        }
      }
    });
  };

  const handleDelete = () => {
    setIsDeleting(true);
    startTransition(async () => {
      const result = await removeFromMyListWithRevalidation(animeId);
      if (result.success) {
        onOpenChange(false);
        onSuccess?.("removed");
        toast("Removed from list", {
          description: animeTitle,
          icon: <Trash2 className="h-4 w-4 text-red-400" />,
        });
      }
      setIsDeleting(false);
      setShowDeleteConfirm(false);
    });
  };

  const statusOptions: {
    value: AnimeStatus;
    label: string;
    icon: typeof Play;
    activeClass: string;
  }[] = [
    {
      value: "WATCHING",
      label: "Watching",
      icon: Play,
      activeClass: "bg-primary text-primary-foreground border-primary",
    },
    {
      value: "COMPLETED",
      label: "Completed",
      icon: Check,
      activeClass: "bg-primary text-primary-foreground border-primary",
    },
    {
      value: "DROPPED",
      label: "Dropped",
      icon: X,
      activeClass: "bg-primary text-primary-foreground border-primary",
    },
  ];

  const deleteConfirmContent = (
    <div className="space-y-4 py-4">
      <p className="text-sm text-muted-foreground">
        Are you sure you want to remove this anime from your list?
      </p>
      <div className="flex gap-3">
        <Button
          variant="outline"
          onClick={() => setShowDeleteConfirm(false)}
          disabled={isDeleting}
          className="flex-1 border-border bg-transparent hover:bg-surface-container-high"
        >
          Cancel
        </Button>
        <Button
          variant="destructive"
          onClick={handleDelete}
          disabled={isDeleting}
          className="flex-1 bg-red-600 hover:bg-red-700"
        >
          {isDeleting ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Removing...
            </>
          ) : (
            "Remove"
          )}
        </Button>
      </div>
    </div>
  );

  const mainContent = (
    <div className="space-y-6 py-4">
      {/* Status Selection */}
      <div className="space-y-3">
        <Label className="text-sm text-muted-foreground">Status</Label>
        <div className="grid grid-cols-3 gap-2">
          {statusOptions.map((option) => {
            const Icon = option.icon;
            const isActive = status === option.value;
            return (
              <button
                key={option.value}
                onClick={() => handleStatusChange(option.value)}
                className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 transition-all ${
                  isActive
                    ? option.activeClass
                    : "border-border bg-surface-container text-muted-foreground hover:border-outline"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="text-xs font-medium">{option.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Episode Progress */}
      {totalEpisodes && totalEpisodes > 1 && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <Label className="text-sm text-muted-foreground">
              {isEditMode ? "Episode Progress" : "Starting Episode"}
            </Label>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleEpisodeChange(Math.max(1, episode - 1))}
                className="w-8 h-8 rounded-lg bg-surface-container border border-border text-foreground hover:bg-surface-container-high transition-colors flex items-center justify-center disabled:opacity-50"
                disabled={episode <= 1}
              >
                −
              </button>
              <span className="text-lg font-semibold text-foreground min-w-16 text-center">
                {episode} / {maxEpisodes}
              </span>
              <button
                onClick={() =>
                  handleEpisodeChange(Math.min(maxEpisodes, episode + 1))
                }
                className="w-8 h-8 rounded-lg bg-surface-container border border-border text-foreground hover:bg-surface-container-high transition-colors flex items-center justify-center disabled:opacity-50"
                disabled={episode >= maxEpisodes}
              >
                +
              </button>
            </div>
          </div>
          <Slider
            value={[episode]}
            onValueChange={(value: number[]) => handleEpisodeChange(value[0])}
            min={1}
            max={maxEpisodes}
            step={1}
            className="w-full"
          />
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex gap-3 pt-2">
        {isEditMode && (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setShowDeleteConfirm(true)}
            aria-label="Remove from list"
            className="text-red-400 hover:text-red-300 hover:bg-red-950/50 shrink-0"
          >
            <Trash2 className="h-5 w-5" />
          </Button>
        )}
        <Button
          onClick={handleSave}
          disabled={isPending}
          className="flex-1 bg-primary hover:bg-primary/90 h-11"
        >
          {isPending ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {isEditMode ? "Saving..." : "Adding..."}
            </>
          ) : isEditMode ? (
            "Save Changes"
          ) : (
            <>
              <Plus className="mr-2 h-4 w-4" />
              Add to My List
            </>
          )}
        </Button>
      </div>
    </div>
  );

  const description = isEditMode ? "Update your progress" : "Add to your list";

  // Desktop: Centered solid modal
  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="bg-surface-container-low border border-border max-w-lg p-6 rounded-2xl">
          <DialogHeader className="text-left space-y-4">
            <div className="flex gap-4">
              {coverImage && (
                <img
                  src={coverImage}
                  alt={animeTitle}
                  className="w-24 h-36 object-cover rounded-xl shrink-0 shadow-lg transition-transform hover:scale-105"
                />
              )}
              <div className="flex-1 min-w-0 pt-2">
                <DialogTitle className="text-foreground text-xl leading-tight line-clamp-2">
                  {animeTitle}
                </DialogTitle>
                <DialogDescription className="mt-2 text-muted-foreground">
                  {description}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {showDeleteConfirm ? deleteConfirmContent : mainContent}
        </DialogContent>
      </Dialog>
    );
  }

  // Mobile: Bottom sheet
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="bg-surface-container-low border-t border-border rounded-t-2xl max-h-[85vh] overflow-y-auto"
      >
        <div className="mx-auto w-12 h-1.5 shrink-0 rounded-full bg-outline-variant mb-4" />

        <SheetHeader className="text-left pb-4">
          <div className="flex gap-4">
            {coverImage && (
              <img
                src={coverImage}
                alt={animeTitle}
                className="w-16 h-24 object-cover rounded-lg shrink-0"
              />
            )}
            <div className="flex-1 min-w-0">
              <SheetTitle className="text-foreground line-clamp-2 text-lg">
                {animeTitle}
              </SheetTitle>
              <SheetDescription className="mt-1">
                {description}
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        {showDeleteConfirm ? deleteConfirmContent : mainContent}
      </SheetContent>
    </Sheet>
  );
}
