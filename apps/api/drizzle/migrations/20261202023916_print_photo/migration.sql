CREATE TABLE "print_photo" (
	"id" uuid PRIMARY KEY,
	"print_job_id" uuid NOT NULL,
	"content_type" text NOT NULL,
	"bytes" bytea NOT NULL,
	"byte_count" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "print_photo_content_type_check" CHECK ("content_type" in ('image/jpeg', 'image/png', 'image/webp'))
);
--> statement-breakpoint
CREATE INDEX "print_photo_print_job_id_created_at_idx" ON "print_photo" ("print_job_id","created_at");--> statement-breakpoint
ALTER TABLE "print_photo" ADD CONSTRAINT "print_photo_print_job_id_print_job_id_fkey" FOREIGN KEY ("print_job_id") REFERENCES "print_job"("id") ON DELETE CASCADE;