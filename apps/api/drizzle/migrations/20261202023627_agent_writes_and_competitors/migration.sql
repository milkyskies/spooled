CREATE TABLE "agent_write" (
	"id" uuid PRIMARY KEY,
	"actor" text NOT NULL,
	"tool" text NOT NULL,
	"subject_kind" text,
	"subject_ref" text,
	"at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_write_subject_check" CHECK (("subject_kind" is null) = ("subject_ref" is null)),
	CONSTRAINT "agent_write_subject_kind_check" CHECK ("subject_kind" in ('design', 'product', 'listing', 'order', 'spool', 'plate', 'printJob', 'task', 'filament', 'workshopItem', 'expense'))
);
--> statement-breakpoint
CREATE TABLE "competitor_snapshot" (
	"id" uuid PRIMARY KEY,
	"listing_id" uuid NOT NULL,
	"shop_name" text NOT NULL,
	"url" text NOT NULL,
	"title" text NOT NULL,
	"price_yen" integer NOT NULL,
	"image_urls" text[] DEFAULT '{}'::text[] NOT NULL,
	"taken_at" timestamp with time zone NOT NULL,
	"note" text,
	"saved_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "competitor_snapshot_price_yen_check" CHECK ("price_yen" >= 0)
);
--> statement-breakpoint
CREATE INDEX "agent_write_actor_at_idx" ON "agent_write" ("actor","at");--> statement-breakpoint
CREATE INDEX "agent_write_subject_idx" ON "agent_write" ("subject_kind","subject_ref","at");--> statement-breakpoint
CREATE INDEX "competitor_snapshot_listing_id_taken_at_idx" ON "competitor_snapshot" ("listing_id","taken_at");--> statement-breakpoint
ALTER TABLE "competitor_snapshot" ADD CONSTRAINT "competitor_snapshot_listing_id_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listing"("id");