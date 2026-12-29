import Link from "next/link";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Calendar, Heart, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

const NoLikedAnime = () => {
  return (
    <div className="flex items-start justify-center pt-8 md:pt-16">
      <Card className="w-full max-w-md bg-surface-container border border-border text-foreground">
        <CardHeader>
          <CardTitle className="text-2xl font-bold text-center text-foreground">
            Start Your Anime Collection
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center space-x-4">
            <div className="rounded-full p-2 bg-primary/15 shrink-0">
              <Calendar className="h-6 w-6 text-primary" />
            </div>
            <p className="text-sm text-muted-foreground">
              Browse this week&apos;s airing schedule
            </p>
          </div>
          <div className="flex items-center space-x-4">
            <div className="rounded-full p-2 bg-primary/15 shrink-0">
              <Plus className="h-6 w-6 text-primary" />
            </div>
            <p className="text-sm text-muted-foreground">
              Add the shows you&apos;re watching to your list
            </p>
          </div>
          <div className="flex items-center space-x-4">
            <div className="rounded-full p-2 bg-primary/15 shrink-0">
              <Heart className="h-6 w-6 text-primary" />
            </div>
            <p className="text-sm text-muted-foreground">
              Track your progress and see when the next episode airs
            </p>
          </div>
          <div className="text-center mt-6">
            <p className="text-muted-foreground text-sm">
              Your list is empty. Start from the schedule!
            </p>
          </div>
        </CardContent>
        <CardFooter className="flex flex-col space-y-2">
          <Button
            asChild
            className="w-full bg-primary text-primary-foreground font-bold hover:bg-primary/80 transition-all duration-200"
          >
            <Link href="/">
              <Calendar className="mr-2 h-4 w-4" /> View Schedule
            </Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
};

export default NoLikedAnime;
