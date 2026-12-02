CREATE TABLE "plate_version_picture" (
	"plate_version_id" uuid PRIMARY KEY,
	"content_type" text NOT NULL,
	"bytes" bytea NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plate_version_picture_content_type_check" CHECK ("content_type" in ('image/jpeg', 'image/png', 'image/webp'))
);
--> statement-breakpoint
CREATE TABLE "plate_version_print" (
	"print_job_id" uuid PRIMARY KEY,
	"plate_version_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plate_version" (
	"id" uuid PRIMARY KEY,
	"plate_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"commit" text,
	"uncommitted" boolean DEFAULT false NOT NULL,
	"changed" text,
	"verdict" text DEFAULT 'untested' NOT NULL,
	"verdict_reason" text,
	"measurements" jsonb DEFAULT '[]' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plate_version_plate_id_number_unique" UNIQUE("plate_id","number"),
	CONSTRAINT "plate_version_number_check" CHECK ("number" > 0),
	CONSTRAINT "plate_version_verdict_check" CHECK ("verdict" in ('untested', 'works', 'works-with-changes', 'failed'))
);
--> statement-breakpoint
CREATE INDEX "plate_version_print_version_idx" ON "plate_version_print" ("plate_version_id");--> statement-breakpoint
ALTER TABLE "plate_version_picture" ADD CONSTRAINT "plate_version_picture_plate_version_id_plate_version_id_fkey" FOREIGN KEY ("plate_version_id") REFERENCES "plate_version"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "plate_version_print" ADD CONSTRAINT "plate_version_print_print_job_id_print_job_id_fkey" FOREIGN KEY ("print_job_id") REFERENCES "print_job"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "plate_version_print" ADD CONSTRAINT "plate_version_print_plate_version_id_plate_version_id_fkey" FOREIGN KEY ("plate_version_id") REFERENCES "plate_version"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "plate_version" ADD CONSTRAINT "plate_version_plate_id_plate_id_fkey" FOREIGN KEY ("plate_id") REFERENCES "plate"("id") ON DELETE CASCADE;