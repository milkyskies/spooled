CREATE TABLE "design_size" (
	"design_id" uuid,
	"key" text,
	"value" numeric(10,3) NOT NULL,
	"unit" text NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "design_size_pkey" PRIMARY KEY("design_id","key"),
	CONSTRAINT "design_size_value_check" CHECK ("value" >= 0)
);
--> statement-breakpoint
CREATE TABLE "listing_file" (
	"id" uuid PRIMARY KEY,
	"product_id" uuid NOT NULL,
	"content_type" text NOT NULL,
	"bytes" bytea NOT NULL,
	"byte_count" integer NOT NULL,
	"sha256" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "listing_file_product_id_sha256_unique" UNIQUE("product_id","sha256"),
	CONSTRAINT "listing_file_content_type_check" CHECK ("content_type" in ('image/jpeg', 'image/png', 'image/webp'))
);
--> statement-breakpoint
CREATE TABLE "listing_image" (
	"id" uuid PRIMARY KEY,
	"listing_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"job" text NOT NULL,
	"kind" text NOT NULL,
	"note" text,
	"file_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "listing_image_kind_check" CHECK ("kind" in ('render', 'photo', 'drawing', 'card'))
);
--> statement-breakpoint
CREATE TABLE "platform_rule" (
	"platform_id" uuid,
	"rule" text,
	"maximum" integer NOT NULL,
	"source" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "platform_rule_pkey" PRIMARY KEY("platform_id","rule"),
	CONSTRAINT "platform_rule_rule_check" CHECK ("rule" in ('titleMax', 'titleShownFirst', 'tagMax', 'descriptionMax', 'imageMax')),
	CONSTRAINT "platform_rule_maximum_check" CHECK ("maximum" >= 0),
	CONSTRAINT "platform_rule_source_check" CHECK (btrim("source") <> '')
);
--> statement-breakpoint
ALTER TABLE "listing" ADD COLUMN "title" text;--> statement-breakpoint
ALTER TABLE "listing" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "listing" ADD COLUMN "tags" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "listing" ADD COLUMN "category" text;--> statement-breakpoint
ALTER TABLE "listing" ADD COLUMN "material" text;--> statement-breakpoint
ALTER TABLE "listing" ADD COLUMN "colour" text;--> statement-breakpoint
ALTER TABLE "listing" ADD COLUMN "dispatch_note" text;--> statement-breakpoint
ALTER TABLE "listing" ADD COLUMN "shop_text" jsonb;--> statement-breakpoint
ALTER TABLE "listing" ADD COLUMN "shop_text_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "listing_image_listing_id_position_idx" ON "listing_image" ("listing_id","position");--> statement-breakpoint
CREATE INDEX "listing_image_file_id_idx" ON "listing_image" ("file_id");--> statement-breakpoint
ALTER TABLE "design_size" ADD CONSTRAINT "design_size_design_id_design_id_fkey" FOREIGN KEY ("design_id") REFERENCES "design"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "listing_file" ADD CONSTRAINT "listing_file_product_id_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id");--> statement-breakpoint
ALTER TABLE "listing_image" ADD CONSTRAINT "listing_image_listing_id_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listing"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "listing_image" ADD CONSTRAINT "listing_image_file_id_listing_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "listing_file"("id");--> statement-breakpoint
ALTER TABLE "platform_rule" ADD CONSTRAINT "platform_rule_platform_id_platform_id_fkey" FOREIGN KEY ("platform_id") REFERENCES "platform"("id");