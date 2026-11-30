CREATE TABLE "menu" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"location" text,
	"items" text DEFAULT '[]' NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "menu_location_unique" UNIQUE("location")
);
--> statement-breakpoint
CREATE TABLE "post_revision" (
	"id" serial PRIMARY KEY NOT NULL,
	"post_id" integer NOT NULL,
	"kind" text DEFAULT 'revision' NOT NULL,
	"title" text NOT NULL,
	"content" text NOT NULL,
	"excerpt" text,
	"seo_title" text,
	"seo_description" text,
	"focus_keyword" text,
	"user_id" text,
	"user_name" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "media" ADD COLUMN "original_data" "bytea";--> statement-breakpoint
ALTER TABLE "post" ADD COLUMN "author_id" text;--> statement-breakpoint
ALTER TABLE "redirect" ADD COLUMN "type" integer DEFAULT 301 NOT NULL;--> statement-breakpoint
ALTER TABLE "redirect" ADD COLUMN "match_type" text DEFAULT 'exact' NOT NULL;--> statement-breakpoint
ALTER TABLE "redirect" ADD COLUMN "enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "redirect" ADD COLUMN "hits" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "redirect" ADD COLUMN "last_hit_at" timestamp;--> statement-breakpoint
ALTER TABLE "redirect" ADD COLUMN "created_at" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "post_revision" ADD CONSTRAINT "post_revision_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "post_revision_post_idx" ON "post_revision" USING btree ("post_id","kind","created_at");