ALTER TABLE "filament_nozzle_setting" ADD COLUMN "flow_ratio" numeric;--> statement-breakpoint
ALTER TABLE "filament_nozzle_setting" ADD COLUMN "fan_min_speed_percent" integer;--> statement-breakpoint
ALTER TABLE "filament_nozzle_setting" ADD COLUMN "fan_max_speed_percent" integer;--> statement-breakpoint
ALTER TABLE "filament_nozzle_setting" ADD COLUMN "overhang_fan_speed_percent" integer;--> statement-breakpoint
ALTER TABLE "filament_nozzle_setting" ADD COLUMN "no_fan_first_layers" integer;--> statement-breakpoint
ALTER TABLE "filament_nozzle_setting" ADD COLUMN "retraction_length_mm" numeric;--> statement-breakpoint
ALTER TABLE "filament_nozzle_setting" ADD COLUMN "retraction_speed_mm_per_s" numeric;--> statement-breakpoint
ALTER TABLE "filament" ADD COLUMN "studio_id" text;--> statement-breakpoint
UPDATE "filament" SET "studio_id" = 'P' || substr(md5("id"::text), 1, 7);--> statement-breakpoint
ALTER TABLE "filament" ADD CONSTRAINT "filament_studio_id_key" UNIQUE("studio_id");--> statement-breakpoint
ALTER TABLE "filament_nozzle_setting" ADD CONSTRAINT "filament_nozzle_setting_flow_ratio_check" CHECK ("flow_ratio" between 0.5 and 1.5);--> statement-breakpoint
ALTER TABLE "filament_nozzle_setting" ADD CONSTRAINT "filament_nozzle_setting_fan_min_check" CHECK ("fan_min_speed_percent" between 0 and 100);--> statement-breakpoint
ALTER TABLE "filament_nozzle_setting" ADD CONSTRAINT "filament_nozzle_setting_fan_max_check" CHECK ("fan_max_speed_percent" between 0 and 100);--> statement-breakpoint
ALTER TABLE "filament_nozzle_setting" ADD CONSTRAINT "filament_nozzle_setting_overhang_fan_check" CHECK ("overhang_fan_speed_percent" between 0 and 100);--> statement-breakpoint
ALTER TABLE "filament_nozzle_setting" ADD CONSTRAINT "filament_nozzle_setting_no_fan_layers_check" CHECK ("no_fan_first_layers" between 0 and 20);--> statement-breakpoint
ALTER TABLE "filament_nozzle_setting" ADD CONSTRAINT "filament_nozzle_setting_retraction_length_check" CHECK ("retraction_length_mm" between 0 and 10);--> statement-breakpoint
ALTER TABLE "filament_nozzle_setting" ADD CONSTRAINT "filament_nozzle_setting_retraction_speed_check" CHECK ("retraction_speed_mm_per_s" between 1 and 200);--> statement-breakpoint
ALTER TABLE "filament" ADD CONSTRAINT "filament_studio_id_check" CHECK ("studio_id" ~ '^P[0-9a-f]{7}$');