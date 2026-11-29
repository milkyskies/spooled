CREATE TABLE "plate_output" (
	"plate_id" uuid,
	"product_id" uuid,
	"quantity" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plate_output_pkey" PRIMARY KEY("plate_id","product_id"),
	CONSTRAINT "plate_output_quantity_check" CHECK ("quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "plate" (
	"id" uuid PRIMARY KEY,
	"design_id" uuid NOT NULL,
	"name" text NOT NULL,
	"minutes" integer,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plate_design_id_name_unique" UNIQUE("design_id","name")
);
--> statement-breakpoint
CREATE TABLE "queue_entry" (
	"id" uuid PRIMARY KEY,
	"plate_id" uuid,
	"label" text,
	"minutes" integer,
	"purpose" text NOT NULL,
	"order_id" uuid,
	"due_on" date,
	"priority" integer DEFAULT 0 NOT NULL,
	"status" text NOT NULL,
	"print_job_id" uuid,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "queue_entry_purpose_check" CHECK ("purpose" in ('stock', 'personal', 'test', 'gift')),
	CONSTRAINT "queue_entry_status_check" CHECK ("status" in ('queued', 'printing', 'done', 'cancelled')),
	CONSTRAINT "queue_entry_subject_check" CHECK ("plate_id" is not null or "label" is not null)
);
--> statement-breakpoint
ALTER TABLE "listing" ADD COLUMN "ship_within_days" integer;--> statement-breakpoint
ALTER TABLE "print_job" ADD COLUMN "plate_id" uuid;--> statement-breakpoint
ALTER TABLE "product" ADD COLUMN "stock_target" integer;--> statement-breakpoint
ALTER TABLE "sale_order" ADD COLUMN "ship_by" date;--> statement-breakpoint
ALTER TABLE "plate_output" ADD CONSTRAINT "plate_output_plate_id_plate_id_fkey" FOREIGN KEY ("plate_id") REFERENCES "plate"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "plate_output" ADD CONSTRAINT "plate_output_product_id_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id");--> statement-breakpoint
ALTER TABLE "plate" ADD CONSTRAINT "plate_design_id_design_id_fkey" FOREIGN KEY ("design_id") REFERENCES "design"("id");--> statement-breakpoint
ALTER TABLE "print_job" ADD CONSTRAINT "print_job_plate_id_plate_id_fkey" FOREIGN KEY ("plate_id") REFERENCES "plate"("id");--> statement-breakpoint
ALTER TABLE "queue_entry" ADD CONSTRAINT "queue_entry_plate_id_plate_id_fkey" FOREIGN KEY ("plate_id") REFERENCES "plate"("id");--> statement-breakpoint
ALTER TABLE "queue_entry" ADD CONSTRAINT "queue_entry_order_id_sale_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "sale_order"("id");--> statement-breakpoint
ALTER TABLE "queue_entry" ADD CONSTRAINT "queue_entry_print_job_id_print_job_id_fkey" FOREIGN KEY ("print_job_id") REFERENCES "print_job"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "listing" ADD CONSTRAINT "listing_ship_within_days_check" CHECK ("ship_within_days" >= 0);--> statement-breakpoint
ALTER TABLE "product" ADD CONSTRAINT "product_stock_target_check" CHECK ("stock_target" >= 0);