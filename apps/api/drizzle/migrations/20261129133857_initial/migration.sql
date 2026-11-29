CREATE TABLE "design" (
	"id" uuid PRIMARY KEY,
	"slug" text NOT NULL UNIQUE,
	"name" text NOT NULL,
	"status" text NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "design_status_check" CHECK ("status" in ('drafting', 'modelled', 'printed', 'selling', 'retired'))
);
--> statement-breakpoint
CREATE TABLE "filament" (
	"id" uuid PRIMARY KEY,
	"key" text NOT NULL UNIQUE,
	"name" text NOT NULL,
	"brand" text NOT NULL,
	"material" text NOT NULL,
	"colour_hex" text,
	"diameter_mm" numeric DEFAULT '1.75' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "filament_material_check" CHECK ("material" in ('PETG', 'TPU', 'PLA', 'PLA_SUPPORT', 'OTHER'))
);
--> statement-breakpoint
CREATE TABLE "product" (
	"id" uuid PRIMARY KEY,
	"design_id" uuid NOT NULL,
	"sku" text NOT NULL UNIQUE,
	"name" text NOT NULL,
	"variant" text,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_status_check" CHECK ("status" in ('active', 'retired'))
);
--> statement-breakpoint
CREATE TABLE "spool" (
	"id" uuid PRIMARY KEY,
	"filament_id" uuid NOT NULL,
	"shop" text NOT NULL,
	"purchased_on" date NOT NULL,
	"price_yen" integer NOT NULL,
	"net_grams" numeric(10,2) NOT NULL,
	"remaining_grams" numeric(10,2) NOT NULL,
	"status" text NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "spool_status_check" CHECK ("status" in ('sealed', 'open', 'empty'))
);
--> statement-breakpoint
ALTER TABLE "product" ADD CONSTRAINT "product_design_id_design_id_fkey" FOREIGN KEY ("design_id") REFERENCES "design"("id");--> statement-breakpoint
ALTER TABLE "spool" ADD CONSTRAINT "spool_filament_id_filament_id_fkey" FOREIGN KEY ("filament_id") REFERENCES "filament"("id");