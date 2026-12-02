CREATE TABLE "spool_change" (
	"id" uuid PRIMARY KEY,
	"spool_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"grams" numeric(10,2) NOT NULL,
	"left_grams" numeric(10,2) NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"actor" text NOT NULL,
	"reason" text,
	"print_job_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "spool_change_kind_check" CHECK ("kind" in ('opening', 'bought', 'imported', 'printed', 'printCorrected', 'weighed', 'adjusted')),
	CONSTRAINT "spool_change_left_grams_check" CHECK ("left_grams" >= 0)
);
--> statement-breakpoint
CREATE INDEX "spool_change_spool_id_created_at_idx" ON "spool_change" ("spool_id","created_at");--> statement-breakpoint
ALTER TABLE "spool_change" ADD CONSTRAINT "spool_change_spool_id_spool_id_fkey" FOREIGN KEY ("spool_id") REFERENCES "spool"("id");--> statement-breakpoint
ALTER TABLE "spool_change" ADD CONSTRAINT "spool_change_print_job_id_print_job_id_fkey" FOREIGN KEY ("print_job_id") REFERENCES "print_job"("id") ON DELETE SET NULL;--> statement-breakpoint
INSERT INTO "spool_change" ("id", "spool_id", "kind", "grams", "left_grams", "at", "actor", "reason") SELECT gen_random_uuid(), "id", 'opening', "remaining_grams", "remaining_grams", now(), 'spooled', 'The grams the spool showed when its list began.' FROM "spool";
