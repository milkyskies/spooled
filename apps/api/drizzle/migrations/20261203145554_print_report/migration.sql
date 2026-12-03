CREATE TABLE "print_report" (
	"id" integer PRIMARY KEY,
	"state" text NOT NULL,
	"plate" text,
	"started_at" timestamp with time zone,
	"remaining_minutes" integer,
	"progress_percent" integer,
	"reported_at" timestamp with time zone NOT NULL,
	CONSTRAINT "print_report_single_row_check" CHECK ("id" = 1),
	CONSTRAINT "print_report_state_check" CHECK ("state" in ('printing', 'paused'))
);
