CREATE TABLE "listing_price" (
	"listing_id" uuid,
	"price_yen" integer NOT NULL,
	"changed_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "listing_price_pkey" PRIMARY KEY("listing_id","changed_on")
);
--> statement-breakpoint
CREATE TABLE "listing" (
	"id" uuid PRIMARY KEY,
	"product_id" uuid NOT NULL,
	"platform_id" uuid NOT NULL,
	"price_yen" integer NOT NULL,
	"url" text,
	"status" text NOT NULL,
	"started_on" date,
	"ended_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "listing_status_check" CHECK ("status" in ('draft', 'live', 'paused', 'ended'))
);
--> statement-breakpoint
CREATE TABLE "platform_fee" (
	"id" uuid PRIMARY KEY,
	"platform_id" uuid NOT NULL,
	"starts_on" date NOT NULL,
	"percent_basis_points" integer NOT NULL,
	"fixed_yen" integer DEFAULT 0 NOT NULL,
	"applies_to" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "platform_fee_platform_id_starts_on_unique" UNIQUE("platform_id","starts_on"),
	CONSTRAINT "platform_fee_applies_to_check" CHECK ("applies_to" in ('items', 'items_and_shipping'))
);
--> statement-breakpoint
CREATE TABLE "platform" (
	"id" uuid PRIMARY KEY,
	"key" text NOT NULL UNIQUE,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "platform_key_check" CHECK ("key" in ('minne', 'creema', 'base', 'mercari', 'mercari_shops', 'booth', 'etsy', 'other'))
);
--> statement-breakpoint
CREATE TABLE "sale_order_item" (
	"order_id" uuid,
	"product_id" uuid,
	"listing_id" uuid,
	"quantity" integer NOT NULL,
	"unit_price_yen" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sale_order_item_pkey" PRIMARY KEY("order_id","product_id"),
	CONSTRAINT "sale_order_item_quantity_check" CHECK ("quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "sale_order" (
	"id" uuid PRIMARY KEY,
	"platform_id" uuid NOT NULL,
	"platform_order_id" text NOT NULL,
	"ordered_at" timestamp with time zone NOT NULL,
	"status" text NOT NULL,
	"items_total_yen" integer NOT NULL,
	"shipping_charged_yen" integer DEFAULT 0 NOT NULL,
	"fee_yen" integer NOT NULL,
	"fee_source" text NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sale_order_platform_id_platform_order_id_unique" UNIQUE("platform_id","platform_order_id"),
	CONSTRAINT "sale_order_status_check" CHECK ("status" in ('paid', 'shipped', 'delivered', 'cancelled', 'refunded')),
	CONSTRAINT "sale_order_fee_source_check" CHECK ("fee_source" in ('rule', 'actual'))
);
--> statement-breakpoint
CREATE TABLE "shipment" (
	"id" uuid PRIMARY KEY,
	"order_id" uuid NOT NULL,
	"method" text NOT NULL,
	"postage_yen" integer NOT NULL,
	"tracking_number" text,
	"shipped_on" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shipment_method_check" CHECK ("method" in ('yu_packet', 'click_post', 'nekopos', 'yu_pack', 'other'))
);
--> statement-breakpoint
ALTER TABLE "listing_price" ADD CONSTRAINT "listing_price_listing_id_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listing"("id");--> statement-breakpoint
ALTER TABLE "listing" ADD CONSTRAINT "listing_product_id_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id");--> statement-breakpoint
ALTER TABLE "listing" ADD CONSTRAINT "listing_platform_id_platform_id_fkey" FOREIGN KEY ("platform_id") REFERENCES "platform"("id");--> statement-breakpoint
ALTER TABLE "platform_fee" ADD CONSTRAINT "platform_fee_platform_id_platform_id_fkey" FOREIGN KEY ("platform_id") REFERENCES "platform"("id");--> statement-breakpoint
ALTER TABLE "sale_order_item" ADD CONSTRAINT "sale_order_item_order_id_sale_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "sale_order"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "sale_order_item" ADD CONSTRAINT "sale_order_item_product_id_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id");--> statement-breakpoint
ALTER TABLE "sale_order_item" ADD CONSTRAINT "sale_order_item_listing_id_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listing"("id");--> statement-breakpoint
ALTER TABLE "sale_order" ADD CONSTRAINT "sale_order_platform_id_platform_id_fkey" FOREIGN KEY ("platform_id") REFERENCES "platform"("id");--> statement-breakpoint
ALTER TABLE "shipment" ADD CONSTRAINT "shipment_order_id_sale_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "sale_order"("id");
--> statement-breakpoint
INSERT INTO "platform" ("id", "key", "name") VALUES
	('019b74ec-4580-74ee-9a65-fd600886f381', 'minne', 'minne'),
	('019b74ec-4580-76ef-828e-4cf71225214d', 'creema', 'Creema'),
	('019b74ec-4580-7682-85d6-3b3fa8842c3e', 'base', 'BASE'),
	('019b74ec-4580-7ef6-a44d-3841eb14f9a7', 'mercari', 'Mercari'),
	('019b74ec-4580-76b3-880e-a55db78f06b3', 'mercari_shops', 'Mercari Shops'),
	('019b74ec-4580-770a-8171-7e99a9928082', 'booth', 'BOOTH'),
	('019b74ec-4580-71d3-a598-5e66c7dc962c', 'etsy', 'Etsy'),
	('019b74ec-4580-7aae-b8f0-c39121b6b4cf', 'other', 'Other');
--> statement-breakpoint
INSERT INTO "platform_fee" ("id", "platform_id", "starts_on", "percent_basis_points", "fixed_yen", "applies_to") VALUES
	('019b74ec-4580-73e1-b003-5571eb6f12fb', '019b74ec-4580-74ee-9a65-fd600886f381', '2026-01-01', 1066, 0, 'items_and_shipping'),
	('019b74ec-4580-7c15-9aff-7e6d6d21f266', '019b74ec-4580-76ef-828e-4cf71225214d', '2026-01-01', 1067, 0, 'items_and_shipping');
