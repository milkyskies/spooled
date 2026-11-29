CREATE TABLE "print_job_filament" (
	"print_job_id" uuid,
	"spool_id" uuid,
	"grams" numeric(10,2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "print_job_filament_pkey" PRIMARY KEY("print_job_id","spool_id")
);
--> statement-breakpoint
CREATE TABLE "print_job_output" (
	"print_job_id" uuid,
	"product_id" uuid,
	"quantity" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "print_job_output_pkey" PRIMARY KEY("print_job_id","product_id"),
	CONSTRAINT "print_job_output_quantity_check" CHECK ("quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "print_job" (
	"id" uuid PRIMARY KEY,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	"minutes" integer,
	"plate" text,
	"design_id" uuid,
	"outcome" text NOT NULL,
	"purpose" text NOT NULL,
	"failure_reason" text,
	"notes" text,
	"source" text NOT NULL,
	"printer_job_id" text UNIQUE,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "print_job_outcome_check" CHECK ("outcome" in ('success', 'failed', 'cancelled')),
	CONSTRAINT "print_job_purpose_check" CHECK ("purpose" in ('stock', 'personal', 'test', 'gift')),
	CONSTRAINT "print_job_source_check" CHECK ("source" in ('manual', 'printer'))
);
--> statement-breakpoint
ALTER TABLE "print_job_filament" ADD CONSTRAINT "print_job_filament_print_job_id_print_job_id_fkey" FOREIGN KEY ("print_job_id") REFERENCES "print_job"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "print_job_filament" ADD CONSTRAINT "print_job_filament_spool_id_spool_id_fkey" FOREIGN KEY ("spool_id") REFERENCES "spool"("id");--> statement-breakpoint
ALTER TABLE "print_job_output" ADD CONSTRAINT "print_job_output_print_job_id_print_job_id_fkey" FOREIGN KEY ("print_job_id") REFERENCES "print_job"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "print_job_output" ADD CONSTRAINT "print_job_output_product_id_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id");--> statement-breakpoint
ALTER TABLE "print_job" ADD CONSTRAINT "print_job_design_id_design_id_fkey" FOREIGN KEY ("design_id") REFERENCES "design"("id");