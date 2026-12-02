ALTER TABLE "plate_output" ADD COLUMN "way" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "plate_output" ADD CONSTRAINT "plate_output_way_check" CHECK ("way" > 0);