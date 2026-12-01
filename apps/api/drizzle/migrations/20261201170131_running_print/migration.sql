CREATE TABLE "running_print" (
	"first_seen_at" timestamp with time zone PRIMARY KEY,
	"run" jsonb NOT NULL,
	"setup" jsonb NOT NULL,
	"start_slots" jsonb NOT NULL,
	"queue_started" boolean DEFAULT false NOT NULL,
	"ended" jsonb,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
