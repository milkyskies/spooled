ALTER TABLE "print_job" ADD COLUMN "started_outside" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "run_file" ADD COLUMN "plate_version_id" uuid;--> statement-breakpoint
ALTER TABLE "sliced_file" ADD COLUMN "model_hash" text;--> statement-breakpoint
ALTER TABLE "plate_sliced_file" ALTER COLUMN "plate_version_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "run_file" ADD CONSTRAINT "run_file_plate_version_id_plate_version_id_fkey" FOREIGN KEY ("plate_version_id") REFERENCES "plate_version"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "plate_sliced_file" DROP CONSTRAINT "plate_sliced_file_plate_version_id_plate_version_id_fkey", ADD CONSTRAINT "plate_sliced_file_plate_version_id_plate_version_id_fkey" FOREIGN KEY ("plate_version_id") REFERENCES "plate_version"("id") ON DELETE CASCADE;--> statement-breakpoint
UPDATE "print_job" SET "started_outside" = true WHERE "review_note" LIKE '%Printed outside spooled:%';
