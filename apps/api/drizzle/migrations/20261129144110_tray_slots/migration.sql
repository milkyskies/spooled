CREATE TABLE "tray_profile" (
	"id" uuid PRIMARY KEY,
	"preset_id" text,
	"material" text NOT NULL,
	"colour_hex" text NOT NULL,
	"filament_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tray_profile_preset_id_material_colour_hex_unique" UNIQUE NULLS NOT DISTINCT("preset_id","material","colour_hex")
);
--> statement-breakpoint
ALTER TABLE "printer_slot" ADD COLUMN "reported_material" text;--> statement-breakpoint
ALTER TABLE "printer_slot" ADD COLUMN "reported_colour_hex" text;--> statement-breakpoint
ALTER TABLE "printer_slot" ADD COLUMN "reported_preset_id" text;--> statement-breakpoint
ALTER TABLE "printer_slot" ADD COLUMN "reported_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "printer_slot" ADD COLUMN "assignment" text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "printer_slot" ADD COLUMN "candidate_spool_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
ALTER TABLE "tray_profile" ADD CONSTRAINT "tray_profile_filament_id_filament_id_fkey" FOREIGN KEY ("filament_id") REFERENCES "filament"("id");--> statement-breakpoint
ALTER TABLE "printer_slot" ADD CONSTRAINT "printer_slot_assignment_check" CHECK ("assignment" in ('manual', 'auto', 'asked'));