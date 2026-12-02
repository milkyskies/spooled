CREATE TABLE "action" (
	"id" uuid PRIMARY KEY,
	"event_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"state" text DEFAULT 'waiting' NOT NULL,
	"subject" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone,
	"locked_until" timestamp with time zone,
	"last_error" text,
	"result" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "action_kind_check" CHECK ("kind" in ('move_queue_entry')),
	CONSTRAINT "action_state_check" CHECK ("state" in ('waiting', 'running', 'trying_again', 'done', 'gave_up', 'too_late', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "plate_sliced_file" (
	"plate_id" uuid NOT NULL,
	"sliced_file_id" uuid NOT NULL,
	"stored_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "print_event" (
	"id" uuid PRIMARY KEY,
	"kind" text NOT NULL,
	"key" text NOT NULL UNIQUE,
	"printer_job_id" text,
	"print_job_id" uuid,
	"plate_name" text,
	"occurred_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "print_event_kind_check" CHECK ("kind" in ('print_started', 'print_ended'))
);
--> statement-breakpoint
CREATE TABLE "sliced_file" (
	"id" uuid PRIMARY KEY,
	"fingerprint" text NOT NULL UNIQUE,
	"filename" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"bytes" bytea NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "print_job" ADD COLUMN "sliced_file_id" uuid;--> statement-breakpoint
CREATE INDEX "action_state_idx" ON "action" ("state");--> statement-breakpoint
CREATE INDEX "plate_sliced_file_plate_id_stored_at_idx" ON "plate_sliced_file" ("plate_id","stored_at");--> statement-breakpoint
CREATE INDEX "print_event_printer_job_id_idx" ON "print_event" ("printer_job_id");--> statement-breakpoint
CREATE INDEX "print_event_print_job_id_idx" ON "print_event" ("print_job_id");--> statement-breakpoint
ALTER TABLE "action" ADD CONSTRAINT "action_event_id_print_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "print_event"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "plate_sliced_file" ADD CONSTRAINT "plate_sliced_file_plate_id_plate_id_fkey" FOREIGN KEY ("plate_id") REFERENCES "plate"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "plate_sliced_file" ADD CONSTRAINT "plate_sliced_file_sliced_file_id_sliced_file_id_fkey" FOREIGN KEY ("sliced_file_id") REFERENCES "sliced_file"("id");--> statement-breakpoint
ALTER TABLE "print_job" ADD CONSTRAINT "print_job_sliced_file_id_sliced_file_id_fkey" FOREIGN KEY ("sliced_file_id") REFERENCES "sliced_file"("id");