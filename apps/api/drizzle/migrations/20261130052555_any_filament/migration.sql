ALTER TABLE "filament" ADD COLUMN "slicer_preset" text;--> statement-breakpoint
ALTER TABLE "filament" ADD COLUMN "speckle_colour_hex" text;--> statement-breakpoint
ALTER TABLE "filament" ADD COLUMN "notes" text;--> statement-breakpoint
ALTER TABLE "filament" DROP CONSTRAINT "filament_material_check", ADD CONSTRAINT "filament_material_check" CHECK ("material" ~ '^[A-Z][A-Z0-9+-]*(_SUPPORT)?$');