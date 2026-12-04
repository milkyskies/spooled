ALTER TABLE "queue_entry" ADD COLUMN "pinned_place" integer;--> statement-breakpoint
ALTER TABLE "queue_entry" ADD COLUMN "pinned_start_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "queue_entry" ADD CONSTRAINT "queue_entry_one_pin_check" CHECK ("pinned_place" is null or "pinned_start_at" is null);--> statement-breakpoint
ALTER TABLE "queue_entry" ADD CONSTRAINT "queue_entry_pinned_place_check" CHECK ("pinned_place" >= 1);