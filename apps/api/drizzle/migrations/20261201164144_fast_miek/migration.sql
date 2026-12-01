CREATE TABLE "print_job_edit" (
	"id" uuid PRIMARY KEY,
	"print_job_id" uuid NOT NULL,
	"actor" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"changes" jsonb NOT NULL,
	"spool_weights" jsonb NOT NULL,
	"stock" jsonb NOT NULL,
	"notices" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "print_job_spool_charge" (
	"print_job_id" uuid,
	"spool_id" uuid,
	"taken_grams" numeric(10,2) NOT NULL,
	"ceiling_grams" numeric(10,2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "print_job_spool_charge_pkey" PRIMARY KEY("print_job_id","spool_id")
);
--> statement-breakpoint
CREATE INDEX "print_job_edit_print_job_id_at_idx" ON "print_job_edit" ("print_job_id","at");--> statement-breakpoint
ALTER TABLE "print_job_edit" ADD CONSTRAINT "print_job_edit_print_job_id_print_job_id_fkey" FOREIGN KEY ("print_job_id") REFERENCES "print_job"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "print_job_spool_charge" ADD CONSTRAINT "print_job_spool_charge_print_job_id_print_job_id_fkey" FOREIGN KEY ("print_job_id") REFERENCES "print_job"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "print_job_spool_charge" ADD CONSTRAINT "print_job_spool_charge_spool_id_spool_id_fkey" FOREIGN KEY ("spool_id") REFERENCES "spool"("id");