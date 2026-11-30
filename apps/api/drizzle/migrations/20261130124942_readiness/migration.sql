CREATE TABLE "task_needed_before_plate" (
	"task_id" uuid,
	"plate_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "task_needed_before_plate_pkey" PRIMARY KEY("task_id","plate_id")
);
--> statement-breakpoint
ALTER TABLE "plate_filament" ADD COLUMN "nozzle_min_c" integer;--> statement-breakpoint
ALTER TABLE "plate_filament" ADD COLUMN "nozzle_max_c" integer;--> statement-breakpoint
ALTER TABLE "plate_filament" ADD COLUMN "bed_c" integer;--> statement-breakpoint
ALTER TABLE "plate" ADD COLUMN "slice_current" boolean;--> statement-breakpoint
ALTER TABLE "plate" ADD COLUMN "slice_changed" text[];--> statement-breakpoint
ALTER TABLE "plate" ADD COLUMN "slice_checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "queue_entry" ADD COLUMN "print_anyway" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "queue_entry" ADD COLUMN "plate_washed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "queue_entry" ADD COLUMN "right_plate_on" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "queue_entry" ADD COLUMN "leveling_on" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "queue_entry" ADD COLUMN "first_layer_watched" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "task_needed_before_plate_plate_id_idx" ON "task_needed_before_plate" ("plate_id");--> statement-breakpoint
ALTER TABLE "task_needed_before_plate" ADD CONSTRAINT "task_needed_before_plate_task_id_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "task"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "task_needed_before_plate" ADD CONSTRAINT "task_needed_before_plate_plate_id_plate_id_fkey" FOREIGN KEY ("plate_id") REFERENCES "plate"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "plate_filament" ADD CONSTRAINT "plate_filament_temperatures_check" CHECK (num_nulls("nozzle_min_c", "nozzle_max_c") in (0, 2) and "nozzle_min_c" <= "nozzle_max_c" and ("bed_c" is null or "nozzle_min_c" is not null));--> statement-breakpoint
ALTER TABLE "plate" ADD CONSTRAINT "plate_slice_check" CHECK (num_nulls("slice_current", "slice_changed", "slice_checked_at") in (0, 3) and "slice_current" = (cardinality("slice_changed") = 0));