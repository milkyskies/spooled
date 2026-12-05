CREATE TABLE "run_file" (
	"first_seen_at" timestamp with time zone PRIMARY KEY,
	"sliced_file_id" uuid,
	"filaments" jsonb DEFAULT '[]' NOT NULL,
	"seconds" integer,
	"attempts" integer DEFAULT 0 NOT NULL,
	"failure" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "run_file_failure_check" CHECK ("failure" in ('login', 'gone', 'http', 'timeout', 'too-large', 'network', 'not-sliced'))
);
--> statement-breakpoint
ALTER TABLE "run_file" ADD CONSTRAINT "run_file_sliced_file_id_sliced_file_id_fkey" FOREIGN KEY ("sliced_file_id") REFERENCES "sliced_file"("id");