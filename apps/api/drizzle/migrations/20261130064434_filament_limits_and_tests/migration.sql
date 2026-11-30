CREATE TABLE "filament_limits" (
	"filament_id" uuid PRIMARY KEY,
	"nozzle_min_c" integer NOT NULL,
	"nozzle_max_c" integer NOT NULL,
	"bed_min_c" integer NOT NULL,
	"bed_max_c" integer NOT NULL,
	"max_flow_mm3_per_s" numeric,
	"basis" text NOT NULL,
	"source" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "filament_limits_nozzle_min_check" CHECK ("nozzle_min_c" between 150 and 350),
	CONSTRAINT "filament_limits_nozzle_max_check" CHECK ("nozzle_max_c" between 150 and 350),
	CONSTRAINT "filament_limits_nozzle_order_check" CHECK ("nozzle_min_c" <= "nozzle_max_c"),
	CONSTRAINT "filament_limits_bed_min_check" CHECK ("bed_min_c" between 20 and 120),
	CONSTRAINT "filament_limits_bed_max_check" CHECK ("bed_max_c" between 20 and 120),
	CONSTRAINT "filament_limits_bed_order_check" CHECK ("bed_min_c" <= "bed_max_c"),
	CONSTRAINT "filament_limits_max_flow_check" CHECK ("max_flow_mm3_per_s" > 0 and "max_flow_mm3_per_s" <= 60),
	CONSTRAINT "filament_limits_basis_check" CHECK ("basis" in ('maker', 'other', 'owner')),
	CONSTRAINT "filament_limits_source_check" CHECK (btrim("source") <> '')
);
--> statement-breakpoint
CREATE TABLE "filament_test" (
	"id" uuid PRIMARY KEY,
	"filament_id" uuid NOT NULL,
	"position" text NOT NULL,
	"nozzle_id" uuid NOT NULL,
	"bed_id" uuid NOT NULL,
	"tested_at" timestamp with time zone NOT NULL,
	"passed" boolean NOT NULL,
	"notes" text,
	"print_job_id" uuid,
	"slicer_preset" text NOT NULL,
	"nozzle_temperature_c" integer,
	"bed_temperature_c" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "filament_test_position_check" CHECK ("position" in ('left-nozzle', 'right-nozzle')),
	CONSTRAINT "filament_test_nozzle_temperature_check" CHECK ("nozzle_temperature_c" between 150 and 350),
	CONSTRAINT "filament_test_bed_temperature_check" CHECK ("bed_temperature_c" between 20 and 120)
);
--> statement-breakpoint
CREATE INDEX "filament_test_filament_id_idx" ON "filament_test" ("filament_id");--> statement-breakpoint
ALTER TABLE "filament_limits" ADD CONSTRAINT "filament_limits_filament_id_filament_id_fkey" FOREIGN KEY ("filament_id") REFERENCES "filament"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "filament_test" ADD CONSTRAINT "filament_test_filament_id_filament_id_fkey" FOREIGN KEY ("filament_id") REFERENCES "filament"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "filament_test" ADD CONSTRAINT "filament_test_nozzle_id_nozzle_id_fkey" FOREIGN KEY ("nozzle_id") REFERENCES "nozzle"("id");--> statement-breakpoint
ALTER TABLE "filament_test" ADD CONSTRAINT "filament_test_bed_id_bed_id_fkey" FOREIGN KEY ("bed_id") REFERENCES "bed"("id");--> statement-breakpoint
ALTER TABLE "filament_test" ADD CONSTRAINT "filament_test_print_job_id_print_job_id_fkey" FOREIGN KEY ("print_job_id") REFERENCES "print_job"("id") ON DELETE SET NULL;