CREATE TABLE "task" (
	"id" uuid PRIMARY KEY,
	"design_id" uuid,
	"text" text NOT NULL,
	"who" text NOT NULL,
	"done_at" timestamp with time zone,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "task_who_check" CHECK ("who" in ('owner', 'agent')),
	CONSTRAINT "task_text_check" CHECK (btrim("text") <> '' and char_length("text") <= 1000)
);
--> statement-breakpoint
INSERT INTO "task" ("id", "design_id", "text", "who", "position")
SELECT gen_random_uuid(), "id", btrim("next_step", E' \t\n\r'), 'owner', 0
FROM "design"
WHERE btrim("next_step", E' \t\n\r') <> '';--> statement-breakpoint
ALTER TABLE "design" DROP COLUMN "next_step";--> statement-breakpoint
CREATE INDEX "task_design_id_position_idx" ON "task" ("design_id","position");--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_design_id_design_id_fkey" FOREIGN KEY ("design_id") REFERENCES "design"("id");