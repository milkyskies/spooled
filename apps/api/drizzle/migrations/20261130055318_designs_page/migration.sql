CREATE TABLE "design_picture" (
	"design_id" uuid PRIMARY KEY,
	"content_type" text NOT NULL,
	"bytes" bytea NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "design_picture_content_type_check" CHECK ("content_type" in ('image/jpeg', 'image/png', 'image/webp'))
);
--> statement-breakpoint
CREATE TABLE "plate_filament" (
	"plate_id" uuid,
	"filament_id" uuid,
	"grams" numeric(10,2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plate_filament_pkey" PRIMARY KEY("plate_id","filament_id"),
	CONSTRAINT "plate_filament_grams_check" CHECK ("grams" > 0)
);
--> statement-breakpoint
ALTER TABLE "design" ADD COLUMN "next_step" text;--> statement-breakpoint
ALTER TABLE "plate" ADD COLUMN "outputs_changed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "design_picture" ADD CONSTRAINT "design_picture_design_id_design_id_fkey" FOREIGN KEY ("design_id") REFERENCES "design"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "plate_filament" ADD CONSTRAINT "plate_filament_plate_id_plate_id_fkey" FOREIGN KEY ("plate_id") REFERENCES "plate"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "plate_filament" ADD CONSTRAINT "plate_filament_filament_id_filament_id_fkey" FOREIGN KEY ("filament_id") REFERENCES "filament"("id");--> statement-breakpoint
ALTER TABLE "design" DROP CONSTRAINT "design_status_check", ADD CONSTRAINT "design_status_check" CHECK ("status" in ('idea', 'drafting', 'modelled', 'printed', 'selling', 'retired'));