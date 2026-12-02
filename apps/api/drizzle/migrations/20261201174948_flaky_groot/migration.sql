CREATE TABLE "alert_phone" (
	"id" uuid PRIMARY KEY,
	"endpoint" text NOT NULL UNIQUE,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"label" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "alert" (
	"id" uuid PRIMARY KEY,
	"key" text NOT NULL,
	"subject" jsonb NOT NULL,
	"state" text NOT NULL,
	"delivery" jsonb NOT NULL,
	"due_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "alert_state_check" CHECK ("state" in ('Waiting', 'Held', 'Sending', 'Sent', 'Summarised', 'NotSent'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "alert_open_key_idx" ON "alert" ("key") WHERE "closed_at" is null;--> statement-breakpoint
CREATE INDEX "alert_due_at_idx" ON "alert" ("due_at");--> statement-breakpoint
CREATE INDEX "alert_state_idx" ON "alert" ("state");--> statement-breakpoint
CREATE INDEX "alert_created_at_idx" ON "alert" ("created_at");