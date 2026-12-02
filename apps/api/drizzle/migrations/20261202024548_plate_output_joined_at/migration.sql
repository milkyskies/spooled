ALTER TABLE "plate_output" ADD COLUMN "joined_at" timestamp with time zone;
--> statement-breakpoint
UPDATE "plate_output" SET "joined_at" = "plate"."outputs_changed_at" FROM "plate" WHERE "plate"."id" = "plate_output"."plate_id" AND "plate"."outputs_changed_at" IS NOT NULL;
