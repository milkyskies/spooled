CREATE TABLE "workshop_item" (
	"id" uuid PRIMARY KEY,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"place" text,
	"note" text,
	"level" text,
	"expense_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workshop_item_kind_check" CHECK ("kind" in ('equipment', 'tool', 'supply')),
	CONSTRAINT "workshop_item_level_check" CHECK ("level" in ('have', 'low', 'out')),
	CONSTRAINT "workshop_item_supply_level_check" CHECK (("kind" = 'supply') = ("level" is not null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "workshop_item_name_unique" ON "workshop_item" (lower(btrim("name")));--> statement-breakpoint
ALTER TABLE "workshop_item" ADD CONSTRAINT "workshop_item_expense_id_fkey" FOREIGN KEY ("expense_id") REFERENCES "expense"("id") ON DELETE SET NULL;