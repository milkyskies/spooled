CREATE TABLE "plate_sliced_file" (
	"plate_id" uuid NOT NULL,
	"sliced_file_id" uuid NOT NULL,
	"stored_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sliced_file" (
	"id" uuid PRIMARY KEY,
	"fingerprint" text NOT NULL UNIQUE,
	"filename" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"bytes" bytea NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "print_job" ADD COLUMN "sliced_file_id" uuid;--> statement-breakpoint
CREATE INDEX "plate_sliced_file_plate_id_stored_at_idx" ON "plate_sliced_file" ("plate_id","stored_at");--> statement-breakpoint
ALTER TABLE "plate_sliced_file" ADD CONSTRAINT "plate_sliced_file_plate_id_plate_id_fkey" FOREIGN KEY ("plate_id") REFERENCES "plate"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "plate_sliced_file" ADD CONSTRAINT "plate_sliced_file_sliced_file_id_sliced_file_id_fkey" FOREIGN KEY ("sliced_file_id") REFERENCES "sliced_file"("id");--> statement-breakpoint
ALTER TABLE "print_job" ADD CONSTRAINT "print_job_sliced_file_id_sliced_file_id_fkey" FOREIGN KEY ("sliced_file_id") REFERENCES "sliced_file"("id");