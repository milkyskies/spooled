ALTER TABLE "driver_failure" RENAME TO "failure";--> statement-breakpoint
ALTER TABLE "failure" RENAME COLUMN "command" TO "context";--> statement-breakpoint
ALTER TABLE "failure" ADD COLUMN "source" text NOT NULL DEFAULT 'driver';--> statement-breakpoint
ALTER TABLE "failure" ALTER COLUMN "source" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "failure" RENAME CONSTRAINT "driver_failure_pkey" TO "failure_pkey";--> statement-breakpoint
ALTER TABLE "failure" RENAME CONSTRAINT "driver_failure_retry_check" TO "failure_retry_check";--> statement-breakpoint
ALTER TABLE "failure" ADD CONSTRAINT "failure_source_check" CHECK ("source" in ('driver', 'http', 'mcp', 'printer-listener', 'camera', 'alerts', 'actions'));--> statement-breakpoint
ALTER INDEX "driver_failure_at_idx" RENAME TO "failure_at_idx";
