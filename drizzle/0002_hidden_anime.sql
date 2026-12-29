CREATE TABLE "hidden_anime" (
	"anime_id" integer PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "hidden_anime" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "hidden_anime" ADD CONSTRAINT "hidden_anime_anime_id_anime_id_fk" FOREIGN KEY ("anime_id") REFERENCES "public"."anime"("id") ON DELETE cascade ON UPDATE no action;