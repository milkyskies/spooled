CREATE TABLE "expense" (
	"id" uuid PRIMARY KEY,
	"spent_on" date NOT NULL,
	"category" text NOT NULL,
	"description" text NOT NULL,
	"vendor" text,
	"amount_yen" integer NOT NULL,
	"depreciation_years" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expense_category_check" CHECK ("category" in ('equipment', 'tools', 'packaging', 'filament_other', 'shipping_supplies', 'fees', 'other'))
);
--> statement-breakpoint
CREATE TABLE "packaging_item" (
	"id" uuid PRIMARY KEY,
	"name" text NOT NULL UNIQUE,
	"unit_cost_yen" integer NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_packaging" (
	"product_id" uuid,
	"packaging_item_id" uuid,
	"quantity" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_packaging_pkey" PRIMARY KEY("product_id","packaging_item_id"),
	CONSTRAINT "product_packaging_quantity_check" CHECK ("quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "stock_movement" (
	"id" uuid PRIMARY KEY,
	"product_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"reason" text NOT NULL,
	"print_job_id" uuid,
	"order_id" uuid,
	"at" timestamp with time zone NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_movement_print_job_id_product_id_reason_unique" UNIQUE("print_job_id","product_id","reason"),
	CONSTRAINT "stock_movement_order_id_product_id_reason_unique" UNIQUE("order_id","product_id","reason"),
	CONSTRAINT "stock_movement_quantity_check" CHECK ("quantity" <> 0),
	CONSTRAINT "stock_movement_reason_check" CHECK ("reason" in ('printed', 'sold', 'returned', 'defect', 'adjust'))
);
--> statement-breakpoint
ALTER TABLE "product_packaging" ADD CONSTRAINT "product_packaging_product_id_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id");--> statement-breakpoint
ALTER TABLE "product_packaging" ADD CONSTRAINT "product_packaging_packaging_item_id_packaging_item_id_fkey" FOREIGN KEY ("packaging_item_id") REFERENCES "packaging_item"("id");--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_product_id_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id");--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_print_job_id_print_job_id_fkey" FOREIGN KEY ("print_job_id") REFERENCES "print_job"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_order_id_sale_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "sale_order"("id") ON DELETE CASCADE;