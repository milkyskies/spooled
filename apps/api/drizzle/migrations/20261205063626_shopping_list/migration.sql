CREATE TABLE "shopping_item" (
	"id" uuid PRIMARY KEY,
	"name" text NOT NULL,
	"count" integer NOT NULL,
	"reason" text,
	"where_to_buy" text,
	"link" text,
	"design_id" uuid,
	"workshop_item_id" uuid,
	"supply_level_before" text,
	"added_by" text NOT NULL,
	"state" text NOT NULL,
	"settled_at" timestamp with time zone,
	"expense_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shopping_item_state_check" CHECK ("state" in ('needed', 'bought', 'dropped')),
	CONSTRAINT "shopping_item_count_check" CHECK ("count" > 0),
	CONSTRAINT "shopping_item_supply_level_before_check" CHECK ("supply_level_before" in ('have', 'low', 'out')),
	CONSTRAINT "shopping_item_settled_check" CHECK (("state" = 'needed') = ("settled_at" is null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "shopping_item_needed_name_unique" ON "shopping_item" (lower(btrim("name"))) WHERE "state" = 'needed';--> statement-breakpoint
CREATE INDEX "shopping_item_state_index" ON "shopping_item" ("state","settled_at");--> statement-breakpoint
ALTER TABLE "shopping_item" ADD CONSTRAINT "shopping_item_design_id_fkey" FOREIGN KEY ("design_id") REFERENCES "design"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "shopping_item" ADD CONSTRAINT "shopping_item_workshop_item_id_fkey" FOREIGN KEY ("workshop_item_id") REFERENCES "workshop_item"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "shopping_item" ADD CONSTRAINT "shopping_item_expense_id_fkey" FOREIGN KEY ("expense_id") REFERENCES "expense"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "agent_write" DROP CONSTRAINT "agent_write_subject_kind_check", ADD CONSTRAINT "agent_write_subject_kind_check" CHECK ("subject_kind" in ('design', 'product', 'listing', 'order', 'spool', 'plate', 'printJob', 'task', 'filament', 'workshopItem', 'expense', 'shoppingItem'));