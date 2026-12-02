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
CREATE INDEX "competitor_snapshot_listing_id_taken_at_idx" ON "competitor_snapshot" ("listing_id","taken_at");--> statement-breakpoint
ALTER TABLE "competitor_snapshot" ADD CONSTRAINT "competitor_snapshot_listing_id_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listing"("id");