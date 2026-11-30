CREATE TABLE "bed" (
	"id" uuid PRIMARY KEY,
	"key" text NOT NULL CONSTRAINT "bed_key_unique" UNIQUE,
	"name" text NOT NULL,
	"bed_type" text NOT NULL,
	"reported_id" text,
	"workshop_item_id" uuid,
	"notes" text,
	"retired_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bed_bed_type_check" CHECK ("bed_type" in ('Cool Plate', 'Engineering Plate', 'High Temp Plate', 'Textured PEI Plate', 'Supertack Plate', '3D Effect Plate'))
);
--> statement-breakpoint
CREATE TABLE "filament_bed_setting" (
	"filament_id" uuid,
	"bed_type" text,
	"usable" boolean NOT NULL,
	"bed_temperature_c" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "filament_bed_setting_pkey" PRIMARY KEY("filament_id","bed_type"),
	CONSTRAINT "filament_bed_setting_bed_type_check" CHECK ("bed_type" in ('Cool Plate', 'Engineering Plate', 'High Temp Plate', 'Textured PEI Plate', 'Supertack Plate', '3D Effect Plate')),
	CONSTRAINT "filament_bed_setting_temperature_check" CHECK ("bed_temperature_c" between 20 and 120)
);
--> statement-breakpoint
CREATE TABLE "filament_nozzle_setting" (
	"filament_id" uuid,
	"diameter_mm" numeric(2,1),
	"slicer_preset" text NOT NULL,
	"nozzle_temperature_c" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "filament_nozzle_setting_pkey" PRIMARY KEY("filament_id","diameter_mm"),
	CONSTRAINT "filament_nozzle_setting_diameter_check" CHECK ("diameter_mm" in (0.2, 0.4, 0.6, 0.8)),
	CONSTRAINT "filament_nozzle_setting_temperature_check" CHECK ("nozzle_temperature_c" between 150 and 350)
);
--> statement-breakpoint
CREATE TABLE "fitted_bed" (
	"position" text PRIMARY KEY,
	"bed_id" uuid,
	"reported_id" text,
	"reported_at" timestamp with time zone,
	"assignment" text NOT NULL,
	"candidate_bed_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fitted_bed_position_check" CHECK ("position" in ('bed')),
	CONSTRAINT "fitted_bed_assignment_check" CHECK ("assignment" in ('manual', 'auto', 'asked'))
);
--> statement-breakpoint
CREATE TABLE "fitted_nozzle" (
	"position" text PRIMARY KEY,
	"nozzle_id" uuid UNIQUE,
	"reported_diameter_mm" numeric,
	"reported_type" text,
	"reported_serial" text,
	"reported_wear" numeric,
	"reported_at" timestamp with time zone,
	"assignment" text NOT NULL,
	"candidate_nozzle_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fitted_nozzle_position_check" CHECK ("position" in ('left-nozzle', 'right-nozzle')),
	CONSTRAINT "fitted_nozzle_assignment_check" CHECK ("assignment" in ('manual', 'auto', 'asked'))
);
--> statement-breakpoint
CREATE TABLE "nozzle" (
	"id" uuid PRIMARY KEY,
	"key" text NOT NULL CONSTRAINT "nozzle_key_unique" UNIQUE,
	"name" text NOT NULL,
	"diameter_mm" numeric(2,1) NOT NULL,
	"flow" text NOT NULL,
	"material" text NOT NULL,
	"fits" text NOT NULL,
	"serial" text CONSTRAINT "nozzle_serial_unique" UNIQUE,
	"workshop_item_id" uuid,
	"notes" text,
	"retired_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "nozzle_diameter_check" CHECK ("diameter_mm" in (0.2, 0.4, 0.6, 0.8)),
	CONSTRAINT "nozzle_flow_check" CHECK ("flow" in ('standard', 'high_flow', 'e3d_high_flow')),
	CONSTRAINT "nozzle_fits_check" CHECK ("fits" in ('left', 'right', 'either'))
);
--> statement-breakpoint
ALTER TABLE "filament" DROP CONSTRAINT "filament_nozzle_temperature_c_check";--> statement-breakpoint
ALTER TABLE "filament" DROP CONSTRAINT "filament_bed_temperature_c_check";--> statement-breakpoint
ALTER TABLE "plate" ADD COLUMN "nozzle_diameter_mm" numeric(2,1);--> statement-breakpoint
ALTER TABLE "plate" ADD COLUMN "bed_type" text;--> statement-breakpoint
ALTER TABLE "print_job" ADD COLUMN "left_nozzle_id" uuid;--> statement-breakpoint
ALTER TABLE "print_job" ADD COLUMN "right_nozzle_id" uuid;--> statement-breakpoint
ALTER TABLE "print_job" ADD COLUMN "bed_id" uuid;--> statement-breakpoint
INSERT INTO "filament_nozzle_setting" ("filament_id", "diameter_mm", "slicer_preset", "nozzle_temperature_c")
SELECT "id", 0.4, "slicer_preset", "nozzle_temperature_c" FROM "filament" WHERE "slicer_preset" IS NOT NULL;--> statement-breakpoint
-- A nozzle setting needs a slicer preset, so a temperature without one is kept in the notes.
UPDATE "filament" SET "notes" = concat_ws(E'\n', "notes", 'Nozzle temperature ' || "nozzle_temperature_c" || ' °C on the 0.4 mm nozzle, kept from before spooled stored settings per nozzle. It has no slicer preset yet.'), "updated_at" = now()
WHERE "slicer_preset" IS NULL AND "nozzle_temperature_c" IS NOT NULL;--> statement-breakpoint
INSERT INTO "filament_bed_setting" ("filament_id", "bed_type", "usable", "bed_temperature_c")
SELECT "id", 'Textured PEI Plate', true, "bed_temperature_c" FROM "filament" WHERE "bed_temperature_c" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "filament" DROP COLUMN "slicer_preset";--> statement-breakpoint
ALTER TABLE "filament" DROP COLUMN "nozzle_temperature_c";--> statement-breakpoint
ALTER TABLE "filament" DROP COLUMN "bed_temperature_c";--> statement-breakpoint
ALTER TABLE "bed" ADD CONSTRAINT "bed_workshop_item_id_fkey" FOREIGN KEY ("workshop_item_id") REFERENCES "workshop_item"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "filament_bed_setting" ADD CONSTRAINT "filament_bed_setting_filament_id_filament_id_fkey" FOREIGN KEY ("filament_id") REFERENCES "filament"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "filament_nozzle_setting" ADD CONSTRAINT "filament_nozzle_setting_filament_id_filament_id_fkey" FOREIGN KEY ("filament_id") REFERENCES "filament"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "fitted_bed" ADD CONSTRAINT "fitted_bed_bed_id_bed_id_fkey" FOREIGN KEY ("bed_id") REFERENCES "bed"("id");--> statement-breakpoint
ALTER TABLE "fitted_nozzle" ADD CONSTRAINT "fitted_nozzle_nozzle_id_nozzle_id_fkey" FOREIGN KEY ("nozzle_id") REFERENCES "nozzle"("id");--> statement-breakpoint
ALTER TABLE "nozzle" ADD CONSTRAINT "nozzle_workshop_item_id_fkey" FOREIGN KEY ("workshop_item_id") REFERENCES "workshop_item"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "print_job" ADD CONSTRAINT "print_job_left_nozzle_id_nozzle_id_fkey" FOREIGN KEY ("left_nozzle_id") REFERENCES "nozzle"("id");--> statement-breakpoint
ALTER TABLE "print_job" ADD CONSTRAINT "print_job_right_nozzle_id_nozzle_id_fkey" FOREIGN KEY ("right_nozzle_id") REFERENCES "nozzle"("id");--> statement-breakpoint
ALTER TABLE "print_job" ADD CONSTRAINT "print_job_bed_id_bed_id_fkey" FOREIGN KEY ("bed_id") REFERENCES "bed"("id");--> statement-breakpoint
ALTER TABLE "plate" ADD CONSTRAINT "plate_nozzle_diameter_check" CHECK ("nozzle_diameter_mm" in (0.2, 0.4, 0.6, 0.8));--> statement-breakpoint
ALTER TABLE "plate" ADD CONSTRAINT "plate_bed_type_check" CHECK ("bed_type" in ('Cool Plate', 'Engineering Plate', 'High Temp Plate', 'Textured PEI Plate', 'Supertack Plate', '3D Effect Plate'));