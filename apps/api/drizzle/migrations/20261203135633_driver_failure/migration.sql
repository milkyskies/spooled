CREATE TABLE "driver_failure" (
	"id" uuid PRIMARY KEY,
	"at" timestamp with time zone NOT NULL,
	"command" jsonb NOT NULL,
	"kind" text NOT NULL,
	"message" text NOT NULL,
	"retry" text NOT NULL,
	"fix" text,
	"detail" jsonb,
	CONSTRAINT "driver_failure_retry_check" CHECK ("retry" in ('safe', 'after-fix', 'never'))
);
--> statement-breakpoint
CREATE INDEX "driver_failure_at_idx" ON "driver_failure" ("at");