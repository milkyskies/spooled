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
ALTER TABLE "plate_version" ADD CONSTRAINT "plate_version_plate_id_plate_id_fkey" FOREIGN KEY ("plate_id") REFERENCES "plate"("id") ON DELETE CASCADE;--> statement-breakpoint
-- Every plate that exists already gets version 1, made when the plate was, and every print of the plate joins it. Only inserts, so no existing row changes. A print names its plate by id only when the run was matched to one, so the others are found by the plate's name within the print's design.
INSERT INTO "plate_version" ("id", "plate_id", "number", "created_at", "updated_at") SELECT gen_random_uuid(), "id", 1, "created_at", "created_at" FROM "plate";--> statement-breakpoint
INSERT INTO "plate_version_print" ("print_job_id", "plate_version_id") SELECT "print_job"."id", "plate_version"."id" FROM "print_job" INNER JOIN "plate_version" ON "plate_version"."plate_id" = "print_job"."plate_id" AND "plate_version"."number" = 1;--> statement-breakpoint
INSERT INTO "plate_version_print" ("print_job_id", "plate_version_id") SELECT "print_job"."id", "plate_version"."id" FROM "print_job" INNER JOIN "plate" ON "plate"."name" = "print_job"."plate" AND "plate"."design_id" = "print_job"."design_id" INNER JOIN "plate_version" ON "plate_version"."plate_id" = "plate"."id" AND "plate_version"."number" = 1 WHERE "print_job"."plate_id" IS NULL ON CONFLICT DO NOTHING;
