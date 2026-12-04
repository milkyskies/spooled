CREATE TABLE "command" (
	"id" text PRIMARY KEY,
	"family" text NOT NULL,
	"open" boolean NOT NULL,
	"slot" text,
	"record" jsonb NOT NULL,
	"requested_at" timestamp with time zone NOT NULL,
	CONSTRAINT "command_family_check" CHECK ("family" in ('studio-job', 'printer-command', 'print-start'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "command_open_family_idx" ON "command" ("family") WHERE "open";--> statement-breakpoint
CREATE INDEX "command_family_requested_at_idx" ON "command" ("family","requested_at");