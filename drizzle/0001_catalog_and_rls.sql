CREATE TABLE "airing_episode" (
	"anime_id" integer NOT NULL,
	"episode" integer NOT NULL,
	"airing_at" timestamp with time zone NOT NULL,
	CONSTRAINT "airing_episode_anime_id_episode_pk" PRIMARY KEY("anime_id","episode")
);
--> statement-breakpoint
ALTER TABLE "airing_episode" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "anime" (
	"id" integer PRIMARY KEY NOT NULL,
	"id_mal" integer,
	"title_romaji" text,
	"title_english" text,
	"title_native" text,
	"cover_image" text NOT NULL,
	"cover_color" text,
	"banner_image" text,
	"description" text,
	"format" text,
	"status" text,
	"episodes" integer,
	"duration" integer,
	"genres" text[] DEFAULT '{}'::text[] NOT NULL,
	"studio" text,
	"season" text,
	"season_year" integer,
	"popularity" integer DEFAULT 0 NOT NULL,
	"average_score" integer,
	"is_adult" boolean DEFAULT false NOT NULL,
	"start_date" date,
	"end_date" date,
	"external_links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"trailer" jsonb,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "anime" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "sync_state" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"last_attempt_at" timestamp with time zone,
	"last_success_at" timestamp with time zone,
	"last_error" text,
	"episodes_synced" integer,
	"anime_synced" integer
);
--> statement-breakpoint
ALTER TABLE "sync_state" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "my_animes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "airing_episode" ADD CONSTRAINT "airing_episode_anime_id_anime_id_fk" FOREIGN KEY ("anime_id") REFERENCES "public"."anime"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "airing_episode_airing_at_idx" ON "airing_episode" USING btree ("airing_at");--> statement-breakpoint
CREATE POLICY "crud-authenticated-policy-select" ON "my_animes" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((select auth.user_id() = "my_animes"."user_id"));--> statement-breakpoint
CREATE POLICY "crud-authenticated-policy-insert" ON "my_animes" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((select auth.user_id() = "my_animes"."user_id"));--> statement-breakpoint
CREATE POLICY "crud-authenticated-policy-update" ON "my_animes" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((select auth.user_id() = "my_animes"."user_id")) WITH CHECK ((select auth.user_id() = "my_animes"."user_id"));--> statement-breakpoint
CREATE POLICY "crud-authenticated-policy-delete" ON "my_animes" AS PERMISSIVE FOR DELETE TO "authenticated" USING ((select auth.user_id() = "my_animes"."user_id"));--> statement-breakpoint
CREATE POLICY "airing_episode_public_read" ON "airing_episode" AS PERMISSIVE FOR SELECT TO "anonymous", "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "anime_public_read" ON "anime" AS PERMISSIVE FOR SELECT TO "anonymous", "authenticated" USING (true);--> statement-breakpoint
-- Legacy hand-written policies from the old scripts/rls-setup.sql (TO public), superseded by the crud-authenticated-* policies above.
DROP POLICY IF EXISTS "users_select_own" ON "my_animes";--> statement-breakpoint
DROP POLICY IF EXISTS "users_insert_own" ON "my_animes";--> statement-breakpoint
DROP POLICY IF EXISTS "users_update_own" ON "my_animes";--> statement-breakpoint
DROP POLICY IF EXISTS "users_delete_own" ON "my_animes";
