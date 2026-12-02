CREATE TABLE "print_question" (
	"print_job_id" uuid PRIMARY KEY,
	"token" text NOT NULL UNIQUE,
	"asked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"answer" text,
	"answered_at" timestamp with time zone,
	"answered_by" text,
	CONSTRAINT "print_question_answer_check" CHECK ("answer" in ('good', 'failed'))
);
--> statement-breakpoint
CREATE INDEX "print_question_open_idx" ON "print_question" ("asked_at") WHERE "answered_at" is null;--> statement-breakpoint
ALTER TABLE "print_question" ADD CONSTRAINT "print_question_print_job_id_print_job_id_fkey" FOREIGN KEY ("print_job_id") REFERENCES "print_job"("id") ON DELETE CASCADE;