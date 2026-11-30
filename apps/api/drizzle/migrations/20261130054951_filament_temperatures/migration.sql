ALTER TABLE "filament" ADD COLUMN "nozzle_temperature_c" integer;--> statement-breakpoint
ALTER TABLE "filament" ADD COLUMN "bed_temperature_c" integer;--> statement-breakpoint
ALTER TABLE "filament" ADD CONSTRAINT "filament_nozzle_temperature_c_check" CHECK ("nozzle_temperature_c" between 150 and 350);--> statement-breakpoint
ALTER TABLE "filament" ADD CONSTRAINT "filament_bed_temperature_c_check" CHECK ("bed_temperature_c" between 20 and 120);