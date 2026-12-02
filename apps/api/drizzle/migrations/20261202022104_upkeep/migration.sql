CREATE TABLE "upkeep_log" (
	"id" uuid PRIMARY KEY,
	"task_id" uuid,
	"task_name" text NOT NULL,
	"owner_name" text NOT NULL,
	"done_at" timestamp with time zone NOT NULL,
	"minutes_at_done" integer NOT NULL,
	"comment" text,
	"done_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "upkeep_task" (
	"id" uuid PRIMARY KEY,
	"name" text NOT NULL,
	"note" text,
	"owner_kind" text NOT NULL,
	"nozzle_id" uuid,
	"bed_id" uuid,
	"interval_hours" integer,
	"interval_source" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "upkeep_task_owner_kind_check" CHECK ("owner_kind" in ('printer', 'nozzle', 'bed')),
	CONSTRAINT "upkeep_task_owner_check" CHECK (("owner_kind" = 'printer' and "nozzle_id" is null and "bed_id" is null)
				or ("owner_kind" = 'nozzle' and "nozzle_id" is not null and "bed_id" is null)
				or ("owner_kind" = 'bed' and "bed_id" is not null and "nozzle_id" is null)),
	CONSTRAINT "upkeep_task_interval_check" CHECK ("interval_hours" is null or ("interval_hours" > 0 and "interval_source" is not null))
);
--> statement-breakpoint
ALTER TABLE "upkeep_log" ADD CONSTRAINT "upkeep_log_task_id_upkeep_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "upkeep_task"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "upkeep_task" ADD CONSTRAINT "upkeep_task_nozzle_id_nozzle_id_fkey" FOREIGN KEY ("nozzle_id") REFERENCES "nozzle"("id");--> statement-breakpoint
ALTER TABLE "upkeep_task" ADD CONSTRAINT "upkeep_task_bed_id_bed_id_fkey" FOREIGN KEY ("bed_id") REFERENCES "bed"("id");