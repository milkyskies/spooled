CREATE TABLE "plate_clearance" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"state" text NOT NULL,
	"cleared_by" jsonb,
	"sender" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "plate_clearance_state_check" CHECK ("state" in ('cleared', 'not_cleared', 'unknown', 'in_use'))
);
--> statement-breakpoint
CREATE INDEX "plate_clearance_at_idx" ON "plate_clearance" ("at");