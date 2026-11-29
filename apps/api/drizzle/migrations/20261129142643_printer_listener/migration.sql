CREATE TABLE "printer_slot" (
	"slot" text PRIMARY KEY,
	"spool_id" uuid UNIQUE,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "print_job" ADD COLUMN "needs_review" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "print_job" ADD COLUMN "review_note" text;--> statement-breakpoint
ALTER TABLE "printer_slot" ADD CONSTRAINT "printer_slot_spool_id_spool_id_fkey" FOREIGN KEY ("spool_id") REFERENCES "spool"("id");